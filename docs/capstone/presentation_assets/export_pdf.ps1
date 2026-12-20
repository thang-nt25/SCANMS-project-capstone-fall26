$ErrorActionPreference = 'Stop'
$pptxPath = 'c:\HW\CAPSTONE\docs\capstone\FA26SE032_SCANMS_Presentation.pptx'
$pdfPath  = 'c:\HW\CAPSTONE\docs\capstone\FA26SE032_SCANMS_Presentation.pdf'
$prevDir  = 'c:\HW\CAPSTONE\docs\capstone\presentation_assets\slide_previews'
New-Item -ItemType Directory -Force -Path $prevDir | Out-Null

$ppt = New-Object -ComObject PowerPoint.Application
try {
    $pres = $ppt.Presentations.Open($pptxPath, $true, $false, $false)
    $pres.SaveAs($pdfPath, 32)
    foreach ($idx in @(1, 6, 7, 14, 15, 16, 17, 18, 19, 24, 31)) {
        $num = $idx.ToString('00')
        $pres.Slides.Item($idx).Export("$prevDir\slide_$num.png", 'PNG', 1600, 900)
    }
    $pres.Close()
} finally {
    $ppt.Quit()
    [System.Runtime.Interopservices.Marshal]::ReleaseComObject($ppt) | Out-Null
}
Write-Host "Exported PDF and 16 slide previews successfully."
