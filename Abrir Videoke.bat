@echo off
title Videoke
cd /d "%~dp0"
py -3.12 -X utf8 servidor.py --abrir || python -X utf8 servidor.py --abrir
pause
