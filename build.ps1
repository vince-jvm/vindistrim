param(
    [switch]$Dev,
    [switch]$Preview
)

Write-Host "Building streaming-sports-ai project..." -ForegroundColor Cyan

# Try different build tools in order of preference
$buildCommands = @(
    @{ Name = "npx"; Command = "npx vite build $(if ($Dev) { '--mode development' } else { '' })" },
    @{ Name = "yarn"; Command = "yarn $(if ($Dev) { 'build:dev' } else { 'build' })" },
    @{ Name = "pnpm"; Command = "pnpm $(if ($Dev) { 'build:dev' } else { 'build' })" },
    @{ Name = "vite"; Command = "vite build $(if ($Dev) { '--mode development' } else { '' })" }
)

$success = $false
foreach ($tool in $buildCommands) {
    try {
        Write-Host "Trying $($tool.Name)..." -ForegroundColor Yellow
        $null = Get-Command $tool.Name.Split(' ')[0] -ErrorAction Stop

        Write-Host "Using $($tool.Name) to build..." -ForegroundColor Green
        Invoke-Expression $tool.Command

        if ($LASTEXITCODE -eq 0) {
            $success = $true
            break
        }
    }
    catch {
        Write-Host "$($tool.Name) not found, trying next option..." -ForegroundColor Gray
    }
}

if (-not $success) {
    Write-Host "Error: No package manager or build tool found." -ForegroundColor Red
    Write-Host "Please install Node.js and npm, or try manually:" -ForegroundColor Yellow
    Write-Host "- npx vite build" -ForegroundColor White
    Write-Host "- yarn build" -ForegroundColor White
    Write-Host "- pnpm build" -ForegroundColor White
    exit 1
}

if ($Preview) {
    Write-Host "Starting preview server..." -ForegroundColor Cyan
    try {
        npx vite preview
    }
    catch {
        Write-Host "Could not start preview server" -ForegroundColor Red
    }
}

Write-Host "Build completed successfully!" -ForegroundColor Green