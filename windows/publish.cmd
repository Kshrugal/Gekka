@echo off
setlocal
cd /d "%~dp0.."
if not exist dist mkdir dist
cl /nologo /std:c11 /O2 /LD /Idriver windows\USB.c /Fodist\USB.obj /Fedist\GekkaUSB.dll /link setupapi.lib winusb.lib || exit /b 1
dotnet publish windows\Gekka.csproj -c Release -r win-x64 --self-contained true -o dist
