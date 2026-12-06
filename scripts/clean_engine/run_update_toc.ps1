param(
    [string]$DocPath = 'c:\HW\CAPSTONE\docs\FA26SE032_SCANMS_Report7_Final_Project_Report_Official.docx',
    [string]$PdfOut  = 'c:\HW\CAPSTONE\docs\FA26SE032_SCANMS_Report7_Final_Project_Report_Official.pdf',
    [string]$MirrorPath = 'c:\HW\CAPSTONE\docs\templates_doc\FA26SE032_HCM_GFA26SE032_Report7_Final_Project_Report\FA26SE032_HCM_GFA26SE032_Report7_Final_Project_Report.docx'
)

$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try {
    $doc = $word.Documents.Open($DocPath)
    Write-Host "Repaginating & updating all fields (SEQ Table/Figure, PAGE, TOC, LOT, LOF)..."
    $doc.Fields.Update() | Out-Null
    foreach ($sec in $doc.Sections) {
        foreach ($f in $sec.Footers) { $f.Range.Fields.Update() | Out-Null }
        foreach ($h in $sec.Headers) { $h.Range.Fields.Update() | Out-Null }
    }
    foreach ($toc in $doc.TablesOfContents) {
        $toc.Update()
    }
    foreach ($tof in $doc.TablesOfFigures) {
        $tof.Update()
    }
    $doc.Repaginate()
    foreach ($toc in $doc.TablesOfContents) {
        $toc.UpdatePageNumbers()
    }
    foreach ($tof in $doc.TablesOfFigures) {
        $tof.UpdatePageNumbers()
    }
    $doc.Save()
    $pages = $doc.ComputeStatistics(2)
    Write-Host "Updated & Saved! Total Pages: $pages"

    if ($PdfOut -ne '') {
        Write-Host "Exporting PDF -> $PdfOut ..."
        $doc.ExportAsFixedFormat($PdfOut, 17) # wdExportFormatPDF = 17
        Write-Host "PDF exported successfully!"
    }
    $doc.Close([ref]$false)

    if ($MirrorPath -ne '' -and (Test-Path (Split-Path $MirrorPath))) {
        Copy-Item -Path $DocPath -Destination $MirrorPath -Force
        Write-Host "Synchronized DOCX mirror -> $MirrorPath"
    }
} finally {
    $word.Quit()
    [System.Runtime.Interopservices.Marshal]::ReleaseComObject($word) | Out-Null
}
