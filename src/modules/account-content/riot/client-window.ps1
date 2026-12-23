# Riot Client penceresini yonetir: giris alanlarini doldurur (fill), one getirir (show), kucultur (minimize).
# 'submit' istenirse giris dugmesine bir kez basar. 'code' panelin mail kutusundan aldigi kodu yazar.
# Captcha'ya dokunmaz: onu kullanici tamamlar.
# 'look' giristen sonra ekranda ne oldugunu okur (Riot'un hatasi ya da kod ekrani); pencereye dokunmaz.
# Bilgiler komut satirinda gorunmesin diye standart girdiden (base64 JSON) okunur; cikti tek kelimedir (ekrandan okunan metin base64).
$ErrorActionPreference = 'Stop'
try {
  $in = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd())) | ConvertFrom-Json
  Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
  $element = [Windows.Automation.AutomationElement]
  $scope = [Windows.Automation.TreeScope]
  $value = [Windows.Automation.ValuePattern]::Pattern
  $frame = [Windows.Automation.WindowPattern]::Pattern
  $root = $in.root.TrimEnd('\') + '\'

  # Yalnizca Riot'un kendi kurulum klasorunden calisan pencereler kabul edilir.
  function Get-ClientWindow {
    $ids = @(Get-Process -Name 'Riot Client' -ErrorAction SilentlyContinue |
      Where-Object { $_.Path -and $_.Path.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { $_.Id })
    if ($ids.Count -eq 0) { return }
    $element::RootElement.FindAll($scope::Children, [Windows.Automation.Condition]::TrueCondition) | Where-Object { $ids -contains $_.Current.ProcessId }
  }
  function Get-Field($window, $id) {
    $window.FindFirst($scope::Descendants, (New-Object Windows.Automation.PropertyCondition($element::AutomationIdProperty, $id)))
  }
  function Get-ByClass($window, $type, $class) {
    $isType = New-Object Windows.Automation.PropertyCondition($element::ControlTypeProperty, $type)
    $window.FindAll($scope::Descendants, $isType) | Where-Object { ($_.Current.ClassName -split '\s+') -contains $class }
  }
  # Giris dugmesinin adi ve kimligi yok; sinifindan taninir. Tek aday yoksa hicbirine basilmaz.
  $backClass = 'login-form-mfa-back-button'
  function Get-SubmitButton($window) {
    $found = @(Get-ByClass $window ([Windows.Automation.ControlType]::Button) 'icon-button' | Where-Object { ($_.Current.ClassName -split '\s+') -notcontains $backClass })
    if ($found.Count -eq 1) { $found[0] }
  }
  # Dugme, pencere yazilani kabul edene kadar kapali durur. Bir kez basar.
  function Submit-Form($window) {
    foreach ($try in 1..10) {
      $button = Get-SubmitButton $window
      if (-not $button) { return $false }
      if ($button.Current.IsEnabled) {
        $button.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
        return $true
      }
      Start-Sleep -Milliseconds 300
    }
    return $false
  }
  # Kod ekraninin tek haneli kutulari, soldan saga.
  $cellClass = 'mfa-field__input'
  function Get-CodeCells($window) { Get-ByClass $window ([Windows.Automation.ControlType]::Edit) $cellClass }
  function ConvertTo-Word($prefix, $text) { $prefix + ':' + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($text)) }
  function Restore($window) {
    $state = $window.GetCurrentPattern($frame)
    if ($state.Current.WindowVisualState -eq 'Minimized') { $state.SetWindowVisualState('Normal') }
    try { $window.SetFocus() } catch { }
  }

  if ($in.action -eq 'look') {
    foreach ($window in @(Get-ClientWindow)) {
      if (@(Get-CodeCells $window).Count -gt 0) {
        $isText = New-Object Windows.Automation.PropertyCondition($element::ControlTypeProperty, [Windows.Automation.ControlType]::Text)
        ConvertTo-Word 'code' (@($window.FindAll($scope::Descendants, $isText) | ForEach-Object { $_.Current.Name }) -join ' '); exit
      }
      # Riot girisi reddedince sifre alanini bosaltir: alan doluysa gorunen hata onceki denemeye aittir.
      $user = Get-Field $window 'username'
      $pass = Get-Field $window 'password'
      if (-not $user -or -not $pass) { continue }
      if ($user.GetCurrentPattern($value).Current.Value -ne $in.username -or $pass.GetCurrentPattern($value).Current.Value.Length -gt 0) { continue }
      # Alanin gecersiz isareti ve kutunun yazisi yalnizca ham agacta gorunur.
      $cache = New-Object Windows.Automation.CacheRequest
      $cache.TreeFilter = [Windows.Automation.Automation]::RawViewCondition
      $cache.Add($element::ClassNameProperty); $cache.Add($element::ControlTypeProperty); $cache.Add($element::NameProperty)
      $active = $cache.Activate()
      try {
        $any = [Windows.Automation.Condition]::TrueCondition
        $all = @($window.FindAll($scope::Descendants, $any))
        if (-not ($all | Where-Object { ($_.Cached.ClassName -split '\s+') -contains 'is-invalid' })) { continue }
        $tips = @($all | Where-Object { $_.Cached.ControlType -eq [Windows.Automation.ControlType]::ToolTip })
        $texts = $tips | ForEach-Object { $_.FindAll($scope::Descendants, $any) } | Where-Object { $_.Cached.ControlType -eq [Windows.Automation.ControlType]::Text } | ForEach-Object { $_.Cached.Name }
      } finally { $active.Dispose() }
      $text = (@($texts) -join ' ').Trim()
      if ($text) { ConvertTo-Word 'rejected' $text; exit }
    }
    'none'; exit
  }

  if ($in.action -eq 'code') {
    foreach ($window in @(Get-ClientWindow)) {
      $cells = @(Get-CodeCells $window)
      if ($cells.Count -ne $in.code.Length) { continue }
      Restore $window
      # Son hane yazilinca ekran kendiliginden ilerleyebilir; o zaman kutular kaybolur.
      try {
        foreach ($i in 0..($cells.Count - 1)) {
          $cells[$i].GetCurrentPattern($value).SetValue([string]$in.code[$i])
          Start-Sleep -Milliseconds 80
        }
        Start-Sleep -Milliseconds 600
        $typed = -join ($cells | ForEach-Object { $_.GetCurrentPattern($value).Current.Value })
      } catch { 'submitted'; exit }
      if (@(Get-CodeCells $window).Count -eq 0) { 'submitted'; exit }
      if ($typed -cne $in.code) { 'rejected'; exit }
      if (Submit-Form $window) { 'submitted' } else { 'filled' }
      exit
    }
    'no_form'; exit
  }

  if ($in.action -ne 'fill') {   # show, minimize
    $windows = @(Get-ClientWindow)
    if ($windows.Count -eq 0) { 'no_window'; exit }
    foreach ($window in $windows) {
      if ($in.action -eq 'minimize') { $window.GetCurrentPattern($frame).SetWindowVisualState('Minimized') } else { Restore $window }
    }
    'done'; exit
  }

  $deadline = [DateTime]::UtcNow.AddMilliseconds($in.waitMs)
  $user = $null; $pass = $null; $form = $null; $seen = $false; $left = $false
  while (-not $form) {
    foreach ($window in @(Get-ClientWindow)) {
      # Kucultulmus pencere yeni ekrani cizmez, giris alanlari aranirken gorunmez: aramadan once geri getirilir.
      if (-not $seen -and $in.raise -ne $false) { Restore $window }
      $seen = $true
      $user = Get-Field $window 'username'
      $pass = Get-Field $window 'password'
      if ($user -and $pass -and $pass.Current.IsPassword) { $form = $window; break }
      # Onceki hesabin kod ekrani acik kaldiysa, istenirse, bir kez geri donulur.
      if (-not $left -and @(Get-CodeCells $window).Count -gt 0) {
        if (-not $in.leaveCode) { 'code'; exit }
        $back = @(Get-ByClass $window ([Windows.Automation.ControlType]::Button) $backClass)
        if ($back.Count -ne 1) { 'code'; exit }
        $back[0].GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
        $left = $true
      }
    }
    if ($form) { break }
    if ([DateTime]::UtcNow -ge $deadline) { if ($seen) { 'no_form' } else { 'no_window' }; exit }
    Start-Sleep -Milliseconds 400
  }

  $userValue = $user.GetCurrentPattern($value)
  $typed = $userValue.Current.Value
  if (-not $in.force -and $typed -and $typed -ne $in.username -and $typed -ne $in.previous) { 'occupied'; exit }

  # Kucultulmus pencere yazilani da islemez; geri getirildikten sonra yazilanin tuttugu dogrulanir.
  Restore $form
  $passValue = $pass.GetCurrentPattern($value)
  $filled = $false
  foreach ($try in 1..12) {
    if ($userValue.Current.Value -cne $in.username) { $userValue.SetValue($in.username) }
    if ($passValue.Current.Value.Length -ne $in.password.Length) { $passValue.SetValue($in.password) }
    Start-Sleep -Milliseconds 300
    if ($userValue.Current.Value -ceq $in.username -and $passValue.Current.Value.Length -eq $in.password.Length) { $filled = $true; break }
  }
  if (-not $filled) { 'rejected'; exit }
  try { $pass.SetFocus() } catch { }
  if ($in.submit -and (Submit-Form $form)) { 'submitted' } else { 'filled' }
} catch {
  'error'
}
