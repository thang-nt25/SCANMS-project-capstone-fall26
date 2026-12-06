$ErrorActionPreference = 'Stop'
$r2 = 'c:\HW\CAPSTONE\docs\SWP490_R2_BM04_Review2-Document'
Get-ChildItem -Path $r2 -Filter 'SEP490_*.docx' | Unblock-File -ErrorAction SilentlyContinue
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
$word.AutomationSecurity = 3
try {
    $names = @(
        'SEP490_FA26SE032_R2_BM01_Design_Brief',
        'SEP490_FA26SE032_R2_BM02_Self_Review_Report',
        'SEP490_FA26SE032_R2_BM03_Record_of_Changes',
        'SEP490_FA26SE032_R2_BM04_Review2_Commitment'
    )
    foreach ($n in $names) {
        $docxPath = Join-Path $r2 "$n.docx"
        $pdfPath  = Join-Path $r2 "$n.pdf"
        $tmpDocx  = Join-Path $env:TEMP "$n.docx"
        $tmpPdf   = Join-Path $env:TEMP "$n.pdf"
        Copy-Item -Path $docxPath -Destination $tmpDocx -Force
        Write-Host "[1] Opening $n ..."
        $d = $word.Documents.Open($tmpDocx, $false, $true)
        Write-Host "[2] Opened ($($d.ComputeStatistics(2)) pages). Saving as PDF via SaveAs2..."
        $d.SaveAs2($tmpPdf, 17)
        Write-Host "[3] Saved PDF. Closing..."
        $d.Close($false)
        Copy-Item -Path $tmpPdf -Destination $pdfPath -Force
        Remove-Item -Path $tmpDocx, $tmpPdf -Force -ErrorAction SilentlyContinue
        Write-Host "[4] DONE: $n.pdf"
    }
} finally {
    $word.Quit($false)
    [System.Runtime.Interopservices.Marshal]::ReleaseComObject($word) | Out-Null
    [GC]::Collect()
    [GC]::WaitForPendingFinalizers()
}
