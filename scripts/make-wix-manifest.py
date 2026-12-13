"""按 build/msvc/Release 的文件树生成 WiX 5 的 .wxs（逐文件 Component）。

安装界面是自建的单一选项页：安装位置 + 是否创建桌面快捷方式。
不使用 WixUI_Advanced——它的欢迎页有「Install」快捷按钮，会跳过安装位置，
用户就选不了目录了。
"""
import os
import re

SRC = r"F:\se_lab\fish\build\msvc\Release"
OUT = r"F:\se_lab\fish\build\release\fish-desktop-0.1.2.wxs"
ICON = r"F:\se_lab\fish\apps\desktop\assets\app.ico"
VERSION = "0.1.2"
SKIP = {"c.err", "c.out", "qml.log", "config.ini"}
SKIP_DIRS = {"shots"}


def scan():
    """收集文件与目录树。"""
    entries = []
    for root, dirs, files in os.walk(SRC):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        rel = os.path.relpath(root, SRC)
        rel = "" if rel == "." else rel
        for f in sorted(files):
            if f in SKIP:
                continue
            entries.append((rel, os.path.join(root, f)))
    return entries


def assign_dir_ids(entries):
    ids = {}
    for rel, _full in entries:
        if not rel:
            continue
        acc = ""
        for part in rel.split("\\"):
            acc = f"{acc}\\{part}" if acc else part
            if acc not in ids:
                ids[acc] = f"d_{len(ids)}"
    return ids


def build_wxs(entries, dir_ids):
    def children(parent):
        prefix = (parent + "\\") if parent else ""
        return sorted(d for d in dir_ids
                      if d.startswith(prefix) and "\\" not in d[len(prefix):])

    def emit_dirs(parent, indent):
        out = []
        for d in children(parent):
            name = d[len(parent) + 1:] if parent else d
            out.append(f'{indent}<Directory Id="{dir_ids[d]}" Name="{name}">')
            out.extend(emit_dirs(d, indent + "  "))
            out.append(f"{indent}</Directory>")
        return out

    L = []
    a = L.append
    a('<?xml version="1.0" encoding="utf-8"?>')
    a('<Wix xmlns="http://wixtoolset.org/schemas/v4/wxs">')
    a('  <Package Name="Fish Vision" Manufacturer="Fish Vision" Version="%s"' % VERSION)
    a('           UpgradeCode="8f3b2c1a-9d4e-4f6a-8b0c-1d2e3f4a5b6c"')
    a('           Scope="perUser" Language="2052" Codepage="936">')
    a('    <MajorUpgrade Schedule="afterInstallInitialize" AllowSameVersionUpgrades="yes"')
    a('                  DowngradeErrorMessage="已安装更新版本的 Fish Vision，请先卸载。" />')
    a('    <MediaTemplate EmbedCab="yes" />')
    a('    <Icon Id="AppIcon" SourceFile="%s" />' % ICON)
    a('    <Property Id="ARPPRODUCTICON" Value="AppIcon" />')
    a('    <Property Id="WIXUI_INSTALLDIR" Value="INSTALLFOLDER" />')
    a('    <Property Id="DESKTOP_SHORTCUT" Value="1" />')

    a('    <Feature Id="Main" Title="Fish Vision" Level="1">')
    a('      <ComponentGroupRef Id="ProductComponents" />')
    a('      <ComponentRef Id="StartMenuShortcut" />')
    a('      <ComponentRef Id="DesktopShortcutComponent" />')
    a('    </Feature>')

    a('    <StandardDirectory Id="LocalAppDataFolder">')
    a('      <Directory Id="INSTALLFOLDER" Name="Fish Vision">')
    L.extend(emit_dirs("", "        "))
    a('      </Directory>')
    a('    </StandardDirectory>')
    a('    <StandardDirectory Id="ProgramMenuFolder">')
    a('      <Directory Id="AppMenuFolder" Name="Fish Vision" />')
    a('    </StandardDirectory>')
    a('    <StandardDirectory Id="DesktopFolder" />')

    a('    <ComponentGroup Id="ProductComponents">')
    for i in range(len(entries)):
        a(f'      <ComponentRef Id="c_{i}" />')
    a('    </ComponentGroup>')

    for i, (rel, full) in enumerate(entries):
        a(f'    <Component Id="c_{i}" Directory="{dir_ids.get(rel, "INSTALLFOLDER")}" Guid="*">')
        a(f'      <File Id="f_{i}" Source="{full}" />')
        a('    </Component>')

    a('    <Component Id="StartMenuShortcut" Directory="AppMenuFolder"')
    a('               Guid="3c7d1e2f-4a5b-6c7d-8e9f-0a1b2c3d4e5f">')
    a('      <Shortcut Id="AppShortcut" Name="Fish Vision"')
    a('                Description="养殖鱼类视频 / 照片智能识别与分析"')
    a('                Target="[INSTALLFOLDER]fish-desktop.exe"')
    a('                WorkingDirectory="INSTALLFOLDER" Icon="AppIcon" />')
    a('      <RemoveFolder Id="RemoveAppMenuFolder" On="uninstall" />')
    a('      <RegistryValue Root="HKCU" Key="Software\\FishVision\\Desktop"')
    a('                     Name="startMenu" Type="integer" Value="1" KeyPath="yes" />')
    a('    </Component>')

    a('    <Component Id="DesktopShortcutComponent" Directory="DesktopFolder"')
    a('               Guid="9b8c7d6e-5f4a-3b2c-1d0e-9f8a7b6c5d4e"')
    a('               Condition="DESKTOP_SHORTCUT=1">')
    a('      <Shortcut Id="DesktopShortcut" Name="Fish Vision"')
    a('                Description="养殖鱼类视频 / 照片智能识别与分析"')
    a('                Target="[INSTALLFOLDER]fish-desktop.exe"')
    a('                WorkingDirectory="INSTALLFOLDER" Icon="AppIcon" />')
    a('      <RegistryValue Root="HKCU" Key="Software\\FishVision\\Desktop"')
    a('                     Name="desktopShortcut" Type="integer" Value="1" KeyPath="yes" />')
    a('    </Component>')

    # ---- 安装界面：单页式（安装位置 + 桌面快捷方式）----
    a('    <UI>')
    a('      <UIRef Id="WixUI_Common" />')
    a('      <TextStyle Id="WixUI_Font_Normal" FaceName="Tahoma" Size="8" />')
    a('      <TextStyle Id="WixUI_Font_Bigger" FaceName="Tahoma" Size="12" />')
    a('      <TextStyle Id="WixUI_Font_Title" FaceName="Tahoma" Size="9" Bold="yes" />')
    for ref in ("BrowseDlg", "CancelDlg", "ProgressDlg", "ExitDialog",
                "FatalError", "UserExit", "WaitForCostingDlg", "InvalidDirDlg",
                "OutOfDiskDlg", "OutOfRbDiskDlg", "FilesInUse", "MsiRMFilesInUse"):
        a(f'      <DialogRef Id="{ref}" />')

    a('      <Dialog Id="OptionsDlg" Width="370" Height="290"')
    a('              Title="Fish Vision 安装程序" NoMinimize="yes">')
    a('        <Control Id="Title" Type="Text" X="15" Y="8" Width="340" Height="15"')
    a('                 Transparent="yes" NoPrefix="yes" Text="安装 Fish Vision" />')
    a('        <Control Id="Desc" Type="Text" X="15" Y="28" Width="340" Height="30"')
    a('                 Transparent="yes" NoPrefix="yes"')
    a('                 Text="请选择安装位置，并确认是否创建桌面快捷方式，然后点击「安装」。" />')
    a('        <Control Id="PathLabel" Type="Text" X="15" Y="76" Width="340" Height="15"')
    a('                 Transparent="yes" NoPrefix="yes" Text="安装位置：" />')
    a('        <Control Id="PathEdit" Type="PathEdit" X="15" Y="93" Width="280" Height="18"')
    a('                 Property="WIXUI_INSTALLDIR" Indirect="yes" />')
    a('        <Control Id="Browse" Type="PushButton" X="300" Y="93" Width="55" Height="18"')
    a('                 Text="浏览..." />')
    a('        <Control Id="ShortcutCheck" Type="CheckBox" X="15" Y="128" Width="340" Height="17"')
    a('                 Property="DESKTOP_SHORTCUT" CheckBoxValue="1"')
    a('                 Text="创建桌面快捷方式" />')
    a('        <Control Id="Hint" Type="Text" X="15" Y="156" Width="340" Height="30"')
    a('                 Transparent="yes" NoPrefix="yes"')
    a('                 Text="可点「浏览...」选择目录，也可直接编辑路径。开始菜单快捷方式始终创建，程序本体约 180 MB。" />')
    a('        <Control Id="Line" Type="Line" X="15" Y="250" Width="340" Height="0" />')
    a('        <Control Id="Install" Type="PushButton" X="236" Y="262" Width="56" Height="17"')
    a('                 Default="yes" Text="安装" />')
    a('        <Control Id="Cancel" Type="PushButton" X="300" Y="262" Width="56" Height="17"')
    a('                 Cancel="yes" Text="取消" />')
    a('      </Dialog>')

    # BrowseDlg 的 PathEdit 靠 _BrowseProperty 定位目标属性，少这一步会报 2819
    # （"Control needs a property linked to it"）。
    a('      <Publish Dialog="OptionsDlg" Control="Browse" Property="_BrowseProperty"')
    a('               Value="[WIXUI_INSTALLDIR]" Order="1" Condition="1" />')
    a('      <Publish Dialog="OptionsDlg" Control="Browse" Event="SpawnDialog"')
    a('               Value="BrowseDlg" Order="2" Condition="1" />')
    a('      <Publish Dialog="OptionsDlg" Control="Install" Event="EndDialog"')
    a('               Value="Return" Order="1" Condition="1" />')
    a('      <Publish Dialog="OptionsDlg" Control="Cancel" Event="SpawnDialog"')
    a('               Value="CancelDlg" Order="1" Condition="1" />')

    # 通用页大多自带按钮事件，但 ExitDialog 的「完成」是由对话框集接的，
    # 自建 UI 必须自己接，否则点了没反应。
    a('      <Publish Dialog="ExitDialog" Control="Finish" Event="EndDialog"'
      ' Value="Return" Order="1" Condition="1" />')

    a('      <InstallUISequence>')
    a('        <Show Dialog="OptionsDlg" Before="ProgressDlg" Condition="NOT Installed" />')
    a('      </InstallUISequence>')
    a('    </UI>')

    a('  </Package>')
    a('</Wix>')
    return "\n".join(L)


def main():
    entries = scan()
    dir_ids = assign_dir_ids(entries)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as fh:
        fh.write(build_wxs(entries, dir_ids))
    print(f"wrote {OUT}: {len(entries)} files, {len(dir_ids)} dirs")


if __name__ == "__main__":
    main()
