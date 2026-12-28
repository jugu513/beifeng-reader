; 北风桌面版 Windows 安装包 —— 由 desktop/build.mjs 调 makensis 构建
; 安装位置：$LOCALAPPDATA\Programs\北风（每用户安装，无需管理员）
; 数据位置：%LOCALAPPDATA%\北风（与主程序分离，卸载不删数据）
; 编码：UTF-8 带 BOM（build.mjs 会确保），否则中文在 makensis 下乱码

!ifndef APP_DIR
  !error "缺少 APP_DIR（win-unpacked 目录）"
!endif
!ifndef OUT_FILE
  !error "缺少 OUT_FILE（输出 exe 路径）"
!endif
!ifndef ICON_FILE
  !error "缺少 ICON_FILE（图标 ico 路径）"
!endif

SetCompressor /SOLID lzma
Unicode true
Name "北风"
BrandingText "北风 · 离线阅读器"
OutFile "${OUT_FILE}"
InstallDir "$LOCALAPPDATA\Programs\北风"
InstallDirRegKey HKCU "Software\北风" "InstallDir"
RequestExecutionLevel user

!include "MUI2.nsh"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\北风"

!define MUI_ICON "${ICON_FILE}"
!define MUI_UNICON "${ICON_FILE}"
!define MUI_DIRECTORYPAGE_TEXT_TOP "安装位置（装在自己用户目录下，不需要管理员权限）："

!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"
!insertmacro MUI_LANGUAGE "English"

Section "北风（必需）" SecMain
  SectionIn RO
  SetOutPath "$INSTDIR"
  File /r "${APP_DIR}\*.*"
  FileOpen $0 "$INSTDIR\installed.flag" w
  FileClose $0

  WriteUninstaller "$INSTDIR\Uninstall.exe"

  CreateDirectory "$SMPROGRAMS\北风"
  CreateShortCut "$SMPROGRAMS\北风\北风.lnk" "$INSTDIR\北风.exe" "" "$INSTDIR\北风.exe" 0
  CreateShortCut "$SMPROGRAMS\北风\卸载北风.lnk" "$INSTDIR\Uninstall.exe" "" "$INSTDIR\北风.exe" 0
  CreateShortCut "$DESKTOP\北风.lnk" "$INSTDIR\北风.exe" "" "$INSTDIR\北风.exe" 0

  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "北风"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${VER}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "Publisher" "jugu513"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\北风.lnk"
  Delete "$SMPROGRAMS\北风\北风.lnk"
  Delete "$SMPROGRAMS\北风\卸载北风.lnk"
  RMDir "$SMPROGRAMS\北风"
  DeleteRegKey HKCU "${UNINSTALL_KEY}"
  DeleteRegValue HKCU "Software\北风" "InstallDir"
  RMDir /r "$INSTDIR"
  ; 数据目录 %LOCALAPPDATA%\北风 刻意保留，卸载不丢书
SectionEnd
