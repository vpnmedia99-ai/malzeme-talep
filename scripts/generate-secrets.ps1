# Malzeme Talep - gizli anahtar ureticisi (Node.js gerekmez)
# Calistirma (proje klasorunde):
#   powershell -ExecutionPolicy Bypass -File .\scripts\generate-secrets.ps1
#
# Uretir: JWT_SECRET, NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY
# Ciktiyi Vercel > Project > Settings > Environment Variables bolumune ekleyin.

$ErrorActionPreference = 'Stop'

function ConvertTo-Base64Url([byte[]]$Bytes) {
    return [Convert]::ToBase64String($Bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
}

function Get-FixedLength([byte[]]$Bytes, [int]$Length) {
    if ($Bytes.Length -eq $Length) { return ,$Bytes }
    $result = New-Object byte[] $Length
    [Array]::Copy($Bytes, 0, $result, $Length - $Bytes.Length, $Bytes.Length)
    return ,$result
}

# VAPID anahtar cifti (P-256 / prime256v1)
$curve = [System.Security.Cryptography.ECCurve+NamedCurves]::nistP256
$ecdsa = [System.Security.Cryptography.ECDsa]::Create($curve)
$params = $ecdsa.ExportParameters($true)

$x = Get-FixedLength $params.Q.X 32
$y = Get-FixedLength $params.Q.Y 32
$d = Get-FixedLength $params.D 32

$publicKey = New-Object byte[] 65
$publicKey[0] = 4
[Array]::Copy($x, 0, $publicKey, 1, 32)
[Array]::Copy($y, 0, $publicKey, 33, 32)

# JWT imza anahtari (48 rastgele bayt)
$jwtBytes = New-Object byte[] 48
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($jwtBytes)

Write-Output ''
Write-Output 'Asagidaki satirlari Vercel ortam degiskenlerine ekleyin:'
Write-Output ''
Write-Output ('JWT_SECRET=' + (ConvertTo-Base64Url $jwtBytes))
Write-Output ('NEXT_PUBLIC_VAPID_PUBLIC_KEY=' + (ConvertTo-Base64Url $publicKey))
Write-Output ('VAPID_PRIVATE_KEY=' + (ConvertTo-Base64Url $d))
Write-Output ''
Write-Output 'Bu degerleri kimseyle paylasmayin ve Git deposuna eklemeyin.'
Write-Output 'VAPID anahtarlarini sonradan degistirirseniz tum cihazlarda bildirimler yeniden acilmalidir.'
