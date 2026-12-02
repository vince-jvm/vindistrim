@echo off
echo Building streaming-sports-ai project...

REM Try to use npx if available
where npx >nul 2>nul
if %errorlevel% equ 0 (
    echo Using npx to build...
    npx vite build
    goto :end
)

REM Try to use yarn if available
where yarn >nul 2>nul
if %errorlevel% equ 0 (
    echo Using yarn to build...
    yarn build
    goto :end
)

REM Try to use pnpm if available
where pnpm >nul 2>nul
if %errorlevel% equ 0 (
    echo Using pnpm to build...
    pnpm build
    goto :end
)

REM Try global vite if available
where vite >nul 2>nul
if %errorlevel% equ 0 (
    echo Using global vite...
    vite build
    goto :end
)

echo Error: No package manager or build tool found.
echo Please install Node.js and npm, or try:
echo - npx vite build
echo - yarn build
echo - pnpm build
pause
exit /b 1

:end
echo Build completed!
pause