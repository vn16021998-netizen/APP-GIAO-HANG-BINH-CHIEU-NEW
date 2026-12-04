@echo off
rem Bam dup de sao luu ngay (khong can cho lich tu dong). Can chay CAI-DAT.bat truoc.
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%LOCALAPPDATA%\GiaoHangBC-OneDrive\dong-bo-onedrive.ps1" -Hien
pause
