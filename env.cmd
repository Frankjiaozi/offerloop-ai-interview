@echo off
rem ============================================================
rem  AI Interview - portable environment bootstrap (cmd.exe)
rem  Usage:  env.cmd            (open a shell with this PATH)
rem          call env.cmd       (inside an existing cmd session)
rem  No registry changes, no system-wide environment variables.
rem ============================================================

set "AI_INTERVIEW_ROOT=%~dp0"

rem Portable Python 3.11 (python.exe + Scripts\pip.exe)
set "PATH=%AI_INTERVIEW_ROOT%.tools\python;%AI_INTERVIEW_ROOT%.tools\python\Scripts;%PATH%"

rem Portable Node.js 20 (node.exe + npm.cmd)
set "PATH=%AI_INTERVIEW_ROOT%.tools\node;%PATH%"

rem PortableGit is optional: system Git is used when .tools\PortableGit is absent
if exist "%AI_INTERVIEW_ROOT%.tools\PortableGit\cmd\git.exe" (
  set "PATH=%AI_INTERVIEW_ROOT%.tools\PortableGit\cmd;%PATH%"
)

rem Keep all package caches and temporary files inside the project
if not exist "%AI_INTERVIEW_ROOT%.cache\tmp" mkdir "%AI_INTERVIEW_ROOT%.cache\tmp"
set "PIP_CACHE_DIR=%AI_INTERVIEW_ROOT%.cache\pip"
set "NPM_CONFIG_CACHE=%AI_INTERVIEW_ROOT%.cache\npm"
set "TMP=%AI_INTERVIEW_ROOT%.cache\tmp"
set "TEMP=%AI_INTERVIEW_ROOT%.cache\tmp"

rem Reproducible, non-interactive Python/npm behaviour
set "PYTHONNOUSERSITE=1"
set "PYTHONUTF8=1"
set "PIP_DISABLE_PIP_VERSION_CHECK=1"
set "NPM_CONFIG_FUND=false"
set "NPM_CONFIG_AUDIT=false"

echo [ai-interview] portable environment ready
echo   root : %AI_INTERVIEW_ROOT%
echo   python: %AI_INTERVIEW_ROOT%.tools\python\python.exe
echo   node  : %AI_INTERVIEW_ROOT%.tools\node\node.exe
echo   cache : %AI_INTERVIEW_ROOT%.cache
