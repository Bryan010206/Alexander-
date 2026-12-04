# Autolote Royal - puente entre Node.js y SQL Server (LocalDB)
# Usa System.Data.SqlClient, que ya viene con Windows: no necesita archivos .node.
# Protocolo: una linea JSON por consulta en stdin, una linea JSON por respuesta en stdout.

$mode = $ExecutionContext.SessionState.LanguageMode.ToString()
if ($mode -ne 'FullLanguage') {
  Write-Output ('{"fatal":"PowerShell esta en modo ' + $mode + ' (restringido por Windows); el puente de SQL no puede funcionar."}')
  exit 1
}

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Data
Add-Type -AssemblyName System.Web.Extensions

$utf8   = New-Object System.Text.UTF8Encoding($false)
$stdin  = New-Object System.IO.StreamReader([Console]::OpenStandardInput(), $utf8)
$stdout = New-Object System.IO.StreamWriter([Console]::OpenStandardOutput(), $utf8)
$stdout.AutoFlush = $true
$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = [int]::MaxValue
$inv = [System.Globalization.CultureInfo]::InvariantCulture
$isoFmt = "yyyy-MM-dd'T'HH:mm:ss.fff'Z'"

function JStr($s) { return $ser.Serialize([string]$s) }

function JVal($v) {
  if ($null -eq $v -or $v -is [System.DBNull]) { return 'null' }
  if ($v -is [bool]) { if ($v) { return 'true' } else { return 'false' } }
  if ($v -is [int] -or $v -is [long] -or $v -is [int16] -or $v -is [byte] -or $v -is [decimal]) { return $v.ToString($inv) }
  if ($v -is [double] -or $v -is [single]) { return $v.ToString('R', $inv) }
  if ($v -is [datetime]) { return '"' + $v.ToString($isoFmt, $inv) + '"' }
  if ($v -is [System.DateTimeOffset]) { return '"' + $v.UtcDateTime.ToString($isoFmt, $inv) + '"' }
  if ($v -is [byte[]]) { return '"' + [Convert]::ToBase64String($v) + '"' }
  return (JStr $v.ToString())
}

$textTypes = @('nvarchar', 'varchar', 'nchar', 'char', 'ntext', 'text')
$dateTypes = @('date', 'datetime', 'datetime2', 'smalldatetime')

function MakeParam($p) {
  $prm = New-Object System.Data.SqlClient.SqlParameter
  $prm.ParameterName = '@' + [string]$p['name']
  $tipo = [string]$p['type']
  $targs = $p['args']
  $val = $p['value']
  $t = $tipo.ToLower()

  if ($t -ne '') {
    if ($t -eq 'numeric') { $t = 'decimal' }
    $prm.SqlDbType = [Enum]::Parse([System.Data.SqlDbType], $t, $true)
    if ($textTypes -contains $t) {
      if ($null -ne $targs -and $targs.Length -gt 0 -and $null -ne $targs[0]) { $prm.Size = [int]$targs[0] } else { $prm.Size = -1 }
    }
    if ($t -eq 'decimal') {
      $prm.Precision = 18; $prm.Scale = 0
      if ($null -ne $targs -and $targs.Length -gt 0) { $prm.Precision = [byte]$targs[0] }
      if ($null -ne $targs -and $targs.Length -gt 1) { $prm.Scale = [byte]$targs[1] }
    }
  }

  if ($null -eq $val -or ($val -is [string] -and $val -eq '' -and $t -ne '' -and -not ($textTypes -contains $t))) {
    $prm.Value = [System.DBNull]::Value
  } elseif ($val -is [string] -and ($dateTypes -contains $t)) {
    $d = [DateTime]::Parse($val, $inv, [System.Globalization.DateTimeStyles]::AdjustToUniversal -bor [System.Globalization.DateTimeStyles]::AssumeUniversal)
    if ($t -eq 'date') { $d = $d.Date }
    $prm.Value = $d
  } elseif ($val -is [string] -and ($t -eq 'decimal' -or $t -eq 'money' -or $t -eq 'smallmoney' -or $t -eq 'float' -or $t -eq 'real')) {
    $prm.Value = [decimal]::Parse($val, $inv)
  } elseif ($val -is [string] -and ($t -eq 'int' -or $t -eq 'bigint' -or $t -eq 'smallint' -or $t -eq 'tinyint')) {
    $prm.Value = [long]::Parse($val, $inv)
  } else {
    $prm.Value = $val
  }
  return ,$prm
}

$stdout.WriteLine('{"ready":true}')

while ($true) {
  $line = $stdin.ReadLine()
  if ($null -eq $line) { break }
  if ($line.Trim() -eq '') { continue }

  $id = 0
  $resp = $null
  try {
    $req = $ser.DeserializeObject($line)
    $id = [int]$req['id']
    $conn = New-Object System.Data.SqlClient.SqlConnection([string]$req['conn'])
    try {
      $conn.Open()
      $cmd = $conn.CreateCommand()
      $cmd.CommandText = [string]$req['text']
      $cmd.CommandTimeout = 30
      if ($null -ne $req['timeout']) { $cmd.CommandTimeout = [int]$req['timeout'] }
      if ([string]$req['kind'] -eq 'proc') { $cmd.CommandType = [System.Data.CommandType]::StoredProcedure }
      $plist = $req['params']
      if ($null -ne $plist) { foreach ($p in $plist) { [void]$cmd.Parameters.Add((MakeParam $p)) } }

      $reader = $cmd.ExecuteReader()
      $sb = New-Object System.Text.StringBuilder
      [void]$sb.Append('{"id":' + $id + ',"ok":true,"recordsets":[')
      $primerSet = $true
      do {
        $n = $reader.FieldCount
        if ($n -gt 0) {
          if (-not $primerSet) { [void]$sb.Append(',') }
          $primerSet = $false
          $keys = New-Object 'string[]' $n
          for ($i = 0; $i -lt $n; $i++) { $keys[$i] = (JStr $reader.GetName($i)) + ':' }
          [void]$sb.Append('[')
          $primeraFila = $true
          while ($reader.Read()) {
            if (-not $primeraFila) { [void]$sb.Append(',') }
            $primeraFila = $false
            [void]$sb.Append('{')
            for ($i = 0; $i -lt $n; $i++) {
              if ($i -gt 0) { [void]$sb.Append(',') }
              [void]$sb.Append($keys[$i])
              [void]$sb.Append((JVal $reader.GetValue($i)))
            }
            [void]$sb.Append('}')
          }
          [void]$sb.Append(']')
        }
      } while ($reader.NextResult())
      $affected = $reader.RecordsAffected
      $reader.Close()
      [void]$sb.Append('],"rowsAffected":' + $affected + '}')
      $resp = $sb.ToString()
    } finally {
      $conn.Dispose()
    }
  } catch {
    $ex = $_.Exception
    while ($null -ne $ex.InnerException -and -not ($ex -is [System.Data.SqlClient.SqlException])) { $ex = $ex.InnerException }
    $num = 0
    if ($ex -is [System.Data.SqlClient.SqlException]) { $num = $ex.Number }
    $resp = '{"id":' + $id + ',"ok":false,"error":' + (JStr $ex.Message) + ',"number":' + $num + '}'
  }
  $stdout.WriteLine($resp)
}
