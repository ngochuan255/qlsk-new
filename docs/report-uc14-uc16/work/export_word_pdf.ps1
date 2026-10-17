param([Parameter(Mandatory=$true)][string]$InputPath,[Parameter(Mandatory=$true)][string]$OutputPath)
$ErrorActionPreference = 'Stop'
$wordApp = $null
$wordDoc = $null
try {
    $wordApp = New-Object -ComObject Word.Application
    $wordApp.Visible = $false
    $wordApp.DisplayAlerts = 0
    $wordApp.AutomationSecurity = 3
    $wordDoc = $wordApp.Documents.Open($InputPath, $false, $true, $false)
    $wordDoc.ExportAsFixedFormat($OutputPath, 17)
    Write-Output 'Word PDF export completed.'
} finally {
    $noSave = 0
    if ($null -ne $wordDoc) { $wordDoc.Close([ref]$noSave); [void][System.Runtime.InteropServices.Marshal]::FinalReleaseComObject($wordDoc) }
    if ($null -ne $wordApp) { $wordApp.Quit(); [void][System.Runtime.InteropServices.Marshal]::FinalReleaseComObject($wordApp) }
}
