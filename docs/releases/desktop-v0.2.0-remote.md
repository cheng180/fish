# Fish Vision 妗岄潰瀹㈡埛绔?v0.2.0-remote

Windows 64 浣嶆闈㈠鎴风锛圦t6 + Qt Quick锛夛紝**榛樿杩炴帴宸查儴缃茬殑浜戠 API**锛屼笉鍐嶄緷璧栫敤鎴锋湰鏈哄惎鍔?NestJS / MySQL / Python worker銆?
## 涓?v0.1.0 鐨勫樊寮?
- `config.ini` 榛樿锛?
```ini
[server]
baseUrl=https://fish.pengweicheng.cn

[auth]
token=
```

- API 璺緞鐢卞鎴风鑷姩鎷兼帴涓?`https://fish.pengweicheng.cn/api/v1`銆?- 鐢ㄦ埛鏈哄櫒涓嶉渶瑕佸畨瑁?Node銆丮ySQL銆丏ocker 鎴栨ā鍨嬫枃浠躲€?- 3D 娴锋磱鑳屾櫙浠嶇敱瀹㈡埛绔唴缃殑 `webui/` 鎻愪緵锛堟湰鍦?HTTP 鏈嶅姟锛夛紝涓嶄緷璧栦簯绔潤鎬佽祫婧愶紱涓氬姟 API 璧颁簯绔€?- 鐧诲綍椤典粛鏄惎鍔ㄩ灞忥紱鏃犳湁鏁?token 涓嶈兘杩涘叆涓氬姟椤点€?
## 鏋勫缓

闇€瑕?Qt 6.5 MSVC 2022 x64锛堝惈 Qt WebEngine锛夛細

```powershell
pwsh scripts/package-desktop.ps1 -Version v0.2.0-remote `
  -QtPrefix E:/Qt/6.5.3/msvc2019_64 `
  -ServerUrl https://fish.pengweicheng.cn
```

浜у嚭锛歚build/release/fish-desktop-win64-v0.2.0-remote.zip`

濡傞渶鍒囧埌 HTTPS 鍩熷悕锛屽彧鏀?`-ServerUrl https://fish.pengweicheng.cn` 閲嶆柊鎵撳寘銆?
## 楠屾敹

鍦?*娌℃湁** Node/MySQL/Docker 鐨勫共鍑€ Windows 10/11 x64 鏈哄櫒锛?
1. 瑙ｅ帇 zip锛屽弻鍑?`fish-desktop.exe`锛?2. 鑳芥墦寮€鐧诲綍椤碉紱
3. 鐢ㄧ鐞嗗憳鎴栧凡鍒涘缓璐﹀彿鐧诲綍锛?4. 杩涘叆鍏绘畺鍦?鍒嗘瀽/鎶ュ憡椤甸潰锛屾帴鍙ｄ笉鎶?DNS/杩炴帴閿欒锛?5. 涓婁紶涓€涓皬瑙嗛锛屼换鍔¤兘杩涘叆闃熷垪锛泈orker 澶勭悊鏈熼棿椤甸潰鍙疆璇€?
## 宸茬煡闄愬埗

- `fish.pengweicheng.cn` 闇€瑕佸厛鎶?DNS `fish` A 璁板綍鎸囧悜 `47.99.72.89`锛涘綋鍓嶅彲鐩存帴鐢?IP銆?- 褰撳墠鏈嶅姟鏄?HTTP锛宼oken 浼氭槑鏂囦紶杈擄紱瀵瑰鍙戣鍓嶅簲鍒囨崲鍒?HTTPS銆?- Qt WebEngine 渚濊禆 D3D11锛涜€佹満鍣?閮ㄥ垎铏氭嫙鏈哄彲鑳介粦灞忋€?- 鏆傛棤鑷姩鏇存柊锛涙湰鐗堜负 zip 渚挎惡鐗堛€?- 鏈嶅姟鍣?2C/1.6G锛屽唴瀛樼揣寮狅紱澶ц棰戝垎鏋愬苟鍙戜笉瀹滈珮銆?

## 发布资产

- GitHub Release：`https://github.com/cheng180/fish/releases/tag/v0.2.0-remote`
- 资产：`fish-desktop-win64-v0.2.0-remote.zip`

> 本 zip 基于已有 v0.1.1 Qt 客户端二进制重新写入 `config.ini`（HTTPS 地址）；源码中的默认地址、README 和打包脚本已同步改为 HTTPS。
