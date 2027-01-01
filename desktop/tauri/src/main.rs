#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::env;
use std::fs::{self, OpenOptions};
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::os::windows::io::AsRawHandle;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use tauri::{Manager, RunEvent, WebviewUrl, WebviewWindowBuilder};
use windows_sys::Win32::Foundation::{CloseHandle, HANDLE};
use windows_sys::Win32::System::JobObjects::{
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
    AssignProcessToJobObject, CreateJobObjectW, JobObjectExtendedLimitInformation,
    SetInformationJobObject, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_OK};

const APP_NAME: &str = "北风";
const EXE_NAME: &str = "北风.exe";
const DATA_ENV: &str = "BEIFENG_DATA_DIR";
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

struct ServiceGuard {
    child: Arc<Mutex<Option<Child>>>,
    job: usize,
}

impl Drop for ServiceGuard {
    fn drop(&mut self) {
        if let Ok(mut slot) = self.child.lock() {
            if let Some(c) = slot.as_mut() {
                let _ = c.kill();
                let _ = c.wait();
            }
        }
        if self.job != 0 {
            unsafe { CloseHandle(self.job as HANDLE) };
        }
    }
}

fn utf16(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

fn alert(msg: &str) {
    let title = utf16(APP_NAME);
    let body = utf16(msg);
    unsafe { MessageBoxW(std::ptr::null_mut(), body.as_ptr(), title.as_ptr(), MB_ICONERROR | MB_OK); }
}

fn log_error(data_dir: &Path, msg: &str) {
    let _ = fs::create_dir_all(data_dir);
    let p = data_dir.join("startup-error.log");
    if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(p) {
        let _ = writeln!(f, "{}", msg);
    }
}

fn fail(data_dir: &Path, msg: &str) -> ! {
    log_error(data_dir, msg);
    alert(msg);
    std::process::exit(1);
}

fn resolve_data_dir(exe_dir: &Path, app_dir: &Path) -> PathBuf {
    if let Some(v) = env::var_os(DATA_ENV) {
        if !v.is_empty() {
            let p = PathBuf::from(v);
            return if p.is_absolute() { p } else { exe_dir.join(p) };
        }
    }
    if let Ok(txt) = fs::read_to_string(app_dir.join("data-dir.txt")) {
        if let Some(line) = txt.lines().map(str::trim).find(|l| !l.is_empty() && !l.starts_with('#')) {
            let p = PathBuf::from(line);
            return if p.is_absolute() { p } else { app_dir.join(p) };
        }
    }
    exe_dir.join("data")
}

fn check_data_dir(data_dir: &Path) -> Result<(), String> {
    fs::create_dir_all(data_dir).map_err(|e| format!("无法创建数据目录：{}", e))?;
    let marker = data_dir.join(".bf-data");
    fs::write(&marker, "{\"app\":\"beifeng\",\"kind\":\"data\",\"version\":\"0.1.0-Preview\"}\n")
        .map_err(|e| format!("数据目录不可写：{}\n把整个文件夹移到 D 盘后重试。", e))?;
    let probe = data_dir.join(".write-probe");
    fs::write(&probe, b"ok")
        .map_err(|e| format!("数据目录不可写：{}\n把整个文件夹移到 D 盘后重试。", e))?;
    let _ = fs::remove_file(&probe);
    Ok(())
}

fn pick_port() -> Result<u16, String> {
    let l = TcpListener::bind("127.0.0.1:0").map_err(|e| format!("无法分配本地端口：{}", e))?;
    l.local_addr().map(|a| a.port()).map_err(|e| format!("无法分配本地端口：{}", e))
}

fn probe_boot(port: u16) -> bool {
    let addr: std::net::SocketAddr = format!("127.0.0.1:{}", port).parse().unwrap();
    let mut stream = match TcpStream::connect_timeout(&addr, Duration::from_millis(400)) {
        Ok(s) => s,
        Err(_) => return false,
    };
    let _ = stream.set_read_timeout(Some(Duration::from_millis(600)));
    let req = format!("GET /api/boot HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nConnection: close\r\n\r\n", port);
    if stream.write_all(req.as_bytes()).is_err() {
        return false;
    }
    let mut buf = Vec::new();
    let mut chunk = [0u8; 4096];
    while buf.len() < 64 * 1024 {
        match stream.read(&mut chunk) {
            Ok(0) => break,
            Ok(n) => buf.extend_from_slice(&chunk[..n]),
            Err(_) => break,
        }
    }
    let text = String::from_utf8_lossy(&buf);
    text.starts_with("HTTP/1.1 200") && text.contains("\"ok\": true") && text.contains("\"mode\": \"dir\"")
}

fn attach_job(child: &Child) -> usize {
    unsafe {
        let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
        if job.is_null() { return 0; }
        let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
        info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        let ok = SetInformationJobObject(
            job,
            JobObjectExtendedLimitInformation,
            &info as *const _ as *const core::ffi::c_void,
            std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
        );
        if ok == 0 || AssignProcessToJobObject(job, child.as_raw_handle() as HANDLE) == 0 {
            CloseHandle(job);
            return 0;
        }
        job as usize
    }
}

fn start_service(app_dir: &Path, data_dir: &Path, log_path: &Path) -> Result<(u16, ServiceGuard), String> {
    let python = app_dir.join("runtime").join("python").join("python.exe");
    if !python.is_file() {
        return Err(format!("缺少内置运行时：{}\n请检查 app/runtime/python/python.exe 是否被杀毒软件隔离。", python.display()));
    }
    let service = app_dir.join("service.py");
    let html = app_dir.join("index.html");
    if !service.is_file() || !html.is_file() {
        return Err(format!("缺少程序文件：{}\n请解压整个文件夹，不要只复制 {}。", service.display(), EXE_NAME));
    }
    let port = pick_port()?;
    let out = OpenOptions::new().create(true).append(true).open(log_path)
        .map_err(|e| format!("无法写入服务日志：{}", e))?;
    let err = out.try_clone().map_err(|e| format!("无法写入服务日志：{}", e))?;
    let child = Command::new(&python)
        .arg(port.to_string())
        .arg(&html)
        .arg(&app_dir)
        .env(DATA_ENV, data_dir)
        .current_dir(&app_dir)
        .stdin(Stdio::null())
        .stdout(Stdio::from(out))
        .stderr(Stdio::from(err))
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map_err(|e| format!("无法启动内置服务：{}\n请检查杀毒软件是否拦截了 app\\runtime\\python\\python.exe。", e))?;
    let job = attach_job(&child);
    let guard = ServiceGuard { child: Arc::new(Mutex::new(Some(child))), job };

    let start = Instant::now();
    let mut attempts = 0u32;
    while start.elapsed() < Duration::from_secs(45) {
        if let Ok(mut slot) = guard.child.lock() {
            if let Some(c) = slot.as_mut() {
                if let Some(status) = c.try_wait().map_err(|e| e.to_string())? {
                    return Err(format!("内置服务启动失败（退出码 {:?}）。\n详情见 data\\service-output.log 与 app\\北风服务.log。", status.code()));
                }
            }
        }
        attempts += 1;
        if probe_boot(port) {
            return Ok((port, guard));
        }
        if attempts % 10 == 0 {
            let _ = fs::OpenOptions::new().create(true).append(true)
                .open(data_dir.join("startup-error.log"))
                .and_then(|mut f| writeln!(f, "--- 启动尝试 {} · 端口 {} ---", attempts, port));
        }
        std::thread::sleep(Duration::from_millis(200));
    }
    Err("北风本地服务启动超时。\n请检查杀毒软件是否拦截了内置 Python 运行时，或查看 data\\service-output.log。".into())
}

fn main() {
    let exe_dir = match env::current_exe().ok().and_then(|p| p.parent().map(|v| v.to_path_buf())) {
        Some(d) => d,
        None => fail(&PathBuf::from("data"), "无法定位程序目录"),
    };
    let app_dir = exe_dir.join("app");
    let data_dir = resolve_data_dir(&exe_dir, &app_dir);
    if let Err(e) = check_data_dir(&data_dir) {
        fail(&data_dir, &e);
    }
    let log_path = data_dir.join("service-output.log");
    let webview_dir = data_dir.join("app-data");
    let stop_flag = Arc::new(AtomicBool::new(false));
    let stop_for_watcher = stop_flag.clone();
    let stop_for_exit = stop_flag.clone();
    let err_data_dir = data_dir.clone();

    let res = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.show();
                let _ = w.set_focus();
            }
        }))
        .setup(move |app| {
            let (port, guard) = match start_service(&app_dir, &err_data_dir, &log_path) {
                Ok(v) => v,
                Err(e) => {
                    log_error(&err_data_dir, &e);
                    alert(&e);
                    return Err(e.into());
                }
            };
            let url: tauri::Url = format!("http://127.0.0.1:{}/index.html", port)
                .parse()
                .map_err(|e| format!("内部地址无效：{}", e))?;
            let handle = app.handle().clone();
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url))
                .title(APP_NAME)
                .inner_size(1180.0, 760.0)
                .min_inner_size(820.0, 560.0)
                .center()
                .resizable(true)
                .data_directory(webview_dir)
                .build()
                .map_err(|e| format!("无法创建窗口：{}\n请确认已安装 Microsoft Edge WebView2 Runtime，并检查杀毒软件是否拦截了程序。", e))?;
            app.manage(guard);

            std::thread::spawn(move || {
                loop {
                    if stop_for_watcher.load(Ordering::SeqCst) { break; }
                    std::thread::sleep(Duration::from_millis(300));
                    let dead = {
                        if let Some(g) = handle.try_state::<ServiceGuard>() {
                            if let Ok(mut slot) = g.child.lock() {
                                match slot.as_mut() {
                                    Some(c) => c.try_wait().ok().flatten().map(|st| st.code()),
                                    None => Some(Some(0)),
                                }
                            } else { None }
                        } else { None }
                    };
                    if let Some(code) = dead {
                        if !stop_for_watcher.load(Ordering::SeqCst) {
                            let msg = format!("{}内置服务意外退出（退出码 {:?}）。\n程序将关闭，请重新打开 {}。\n详情见 data\\startup-error.log 与 data\\service-output.log。", APP_NAME, code, EXE_NAME);
                            log_error(&err_data_dir, &msg);
                            alert(&msg);
                        }
                        handle.exit(0);
                        break;
                    }
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    res.run(move |_app, event| {
        if matches!(event, RunEvent::ExitRequested { .. } | RunEvent::Exit) {
            stop_for_exit.store(true, Ordering::SeqCst);
        }
    });
}
