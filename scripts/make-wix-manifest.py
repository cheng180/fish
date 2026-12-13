"""按 build/msvc/Release 的文件树生成 WiX 5 的 .wxs（逐文件 Component）。"""
import os
import re

SRC = r"F:\se_lab\fish\build\msvc\Release"
OUT = r"F:\se_lab\fish\build\release\fish-desktop-0.1.2.wxs"
ICON = r"F:\se_lab\fish\apps\desktop\assets\app.ico"
SKIP = {"c.err", "c.out", "qml.log"}


def sid(s):
    return re.sub(r"[^A-Za-z0-9_]", "_", s)


entries = []  # (rel_dir, filename, full_path)
for root, _dirs, files in os.walk(SRC):
    rel = os.path.relpath(root, SRC)
    rel = "" if rel == "." else rel
    for f in sorted(files):
        if f in SKIP:
            continue
        entries.append((rel, f, os.path.join(root, f)))

dir_ids = {}
for rel, _f, _full in entries:
    if not rel:
        continue
    parts = rel.split("\\")
    acc = ""
    for p in parts:
        acc = f"{acc}\\{p}" if acc else p
        if acc not in dir_ids:
            dir_ids[acc] = f"d_{len(dir_ids)}"


def child_dirs(parent):
    prefix = (parent + "\\") if parent else ""
    out = []
    for d in dir_ids:
        if d.startswith(prefix) and "\\" not in d[len(prefix):]:
            out.append(d)
    return sorted(out)


def emit_dirs(parent, indent):
    buf = []
    for d in child_dirs(parent):
        buf.append(f"{indent}<Directory Id=\"{dir_ids[d]}\" Name=\"{d[len(parent)+1:] if parent else d}\">")
        buf.extend(emit_dirs(d, indent + "  "))
        buf.append(f"{indent}</Directory>")
    return buf


L = []
L.append('<?xml version="1.0" encoding="utf-8"?>')
L.append('<Wix xmlns="http://wixtoolset.org/schemas/v4/wxs" xmlns:ui="http://wixtoolset.org/schemas/v4/wxs/ui">')
L.append('  <Package Name="Fish Vision" Manufacturer="Fish Vision" Version="0.1.2"')
L.append('           UpgradeCode="8f3b2c1a-9d4e-4f6a-8b0c-1d2e3f4a5b6c" Scope="perUser" Language="2052" Codepage="936">')
L.append('    <MajorUpgrade DowngradeErrorMessage="已安装更新版本的 Fish Vision，请先卸载。" />')
L.append('    <MediaTemplate EmbedCab="yes" />')
L.append(f'    <Icon Id="AppIcon" SourceFile="{ICON}" />')
L.append('    <Property Id="ARPPRODUCTICON" Value="AppIcon" />')
L.append('    <Property Id="ApplicationFolderName" Value="Fish Vision" />')
L.append('    <Property Id="WixAppFolder" Value="WixPerUserFolder" />')
L.append('    <Feature Id="Main" Title="Fish Vision" Level="1">')
L.append('      <ComponentGroupRef Id="ProductComponents" />')
L.append('      <ComponentRef Id="StartMenuShortcut" />')
L.append('    </Feature>')
L.append('    <StandardDirectory Id="LocalAppDataFolder">')
L.append('      <Directory Id="INSTALLFOLDER" Name="FishVision">')
L.extend(emit_dirs("", "        "))
L.append('      </Directory>')
L.append('    </StandardDirectory>')
L.append('    <StandardDirectory Id="ProgramMenuFolder">')
L.append('      <Directory Id="AppMenuFolder" Name="Fish Vision" />')
L.append('    </StandardDirectory>')
L.append('    <ComponentGroup Id="ProductComponents">')
for i, _e in enumerate(entries):
    L.append(f'      <ComponentRef Id="c_{i}" />')
L.append('    </ComponentGroup>')

for i, (rel, f, full) in enumerate(entries):
    did = dir_ids.get(rel, "INSTALLFOLDER")
    L.append(f'    <Component Id="c_{i}" Directory="{did}" Guid="*">')
    L.append(f'      <File Id="f_{i}" Source="{full}" />')
    L.append('    </Component>')

L.append('    <Component Id="StartMenuShortcut" Directory="AppMenuFolder" Guid="3c7d1e2f-4a5b-6c7d-8e9f-0a1b2c3d4e5f">')
L.append('      <Shortcut Id="AppShortcut" Name="Fish Vision" Description="养殖鱼类视频 / 照片智能识别与分析"')
L.append('                Target="[INSTALLFOLDER]fish-desktop.exe" WorkingDirectory="INSTALLFOLDER" Icon="AppIcon" />')
L.append('      <RemoveFolder Id="RemoveAppMenuFolder" On="uninstall" />')
L.append('      <RegistryValue Root="HKCU" Key="Software\\FishVision\\Desktop" Name="installed" Type="integer" Value="1" KeyPath="yes" />')
L.append('    </Component>')
L.append('    <ui:WixUI Id="WixUI_Advanced" />')
L.append('  </Package>')
L.append('</Wix>')

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w", encoding="utf-8") as fh:
    fh.write("\n".join(L))
print(f"wrote {OUT}: {len(entries)} files, {len(dir_ids)} dirs")
