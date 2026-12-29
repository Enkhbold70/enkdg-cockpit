@echo off
rem Start EnkDG by hand (normally the "EnkDG" scheduled task starts it at logon) and open the dashboard.
cd /d "%~dp0"
start "" http://localhost:4520
node server\main.ts
