#!/usr/bin/env bash
# 交叉编译 Windows 桌面壳（需要 Rust + x86_64-pc-windows-gnu + mingw-w64）。
set -e
rustup target add x86_64-pc-windows-gnu
cargo build --release --target x86_64-pc-windows-gnu
