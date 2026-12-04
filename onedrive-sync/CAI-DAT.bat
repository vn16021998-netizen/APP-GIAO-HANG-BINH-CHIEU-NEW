@echo off
rem Bam dup file nay de cai dat sao luu Supabase -> OneDrive
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0cai-dat.ps1"
