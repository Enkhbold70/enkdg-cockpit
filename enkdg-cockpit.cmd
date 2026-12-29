@echo off
rem Start EnkDG Cockpit by hand (normally the "EnkDG Cockpit" scheduled task starts it at logon) and open the dashboard.
cd /d "%~dp0"
start "" http://localhost:4520
node server\main.ts
