@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 钓鱼城 · 折鞭
where node >nul 2>nul
if %errorlevel%==0 (
  echo 正在启动钓鱼城本地服务器...
  start "" "http://127.0.0.1:8080/"
  node serve.mjs
  goto :eof
)
where python >nul 2>nul
if %errorlevel%==0 (
  echo 正在启动钓鱼城本地服务器...
  start "" "http://127.0.0.1:8080/"
  python -m http.server 8080 --bind 127.0.0.1
  goto :eof
)
echo 未找到 Node.js 或 Python。
echo 请先安装 Node.js（推荐）或 Python，再双击本文件。
pause
