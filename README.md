# Fish Farm Video Intelligence

## 鍦ㄧ嚎璁块棶

- 缃戠珯锛?https://fish.pengweicheng.cn/>
- 鐧诲綍锛?https://fish.pengweicheng.cn/login>
- API 鍋ュ悍妫€鏌ワ細<https://fish.pengweicheng.cn/api/v1/health>
- 妗岄潰瀹㈡埛绔紙Qt6锛岄粯璁よ繛浜戠锛夛細[`docs/releases/desktop-v0.2.0-remote.md`](docs/releases/desktop-v0.2.0-remote.md)
- 闃块噷浜戦儴缃茶鏄庯細[`deploy/aliyun/README.md`](deploy/aliyun/README.md)
- 瀹㈡埛绔繙绋嬪寲鏂规锛歔`docs/瀹㈡埛绔繙绋嬪寲鍙戣鏂规.md`](docs/瀹㈡埛绔繙绋嬪寲鍙戣鏂规.md)

> 绾夸笂鍚庣浣跨敤闃块噷浜?MySQL + MinIO 妯″瀷浠擄紱閭楠岃瘉鐮佸凡閰嶇疆 SMTP锛屾敞鍐?閭鐧诲綍鍙敤銆?

鍏绘畺楸肩被瑙嗛/鐓х墖璇嗗埆涓庡垎鏋愮郴缁熴€傚綋鍓嶉樁娈典互鈥滅敤鎴蜂笂浼犲吇娈栧満瑙嗛鎴栫収鐗囨壒娆★紙鍗曞浘/澶氬浘/ZIP锛夛紝鍚庡彴寮傛鍒嗘瀽锛屾挱鏀惧垎鍓叉帺鐮?妫€娴嬫鍙犲姞瑙嗛鎴栨煡鐪嬮€愬紶鏍囨敞鍥句笌鎶ュ憡鈥濅负浜や粯鐩爣锛涚‖浠舵憚鍍忓ご瀹炴椂鎺ュ叆浣滀负鍚庣画閫傞厤鑳藉姏銆?
## 鏂囨。鍏ュ彛

- [浜у搧闇€姹傛枃妗(docs/requirements/product-requirements.md)
- [璇︾粏璁捐鏂囨。](docs/design/technical-design.md)
- [妯″瀷妯″潡璇︾粏璁捐](docs/design/modules/model-image-understanding.md)
- [鍗佺被楸肩瀹炰緥鍒嗗壊璁捐](docs/design/modules/fish-species-segmentation.md)
- [鐓х墖鎵归噺鍒嗘瀽璁捐](docs/design/photo-analysis.md)
- [鍥㈤槦鍗忎綔涓庝粨搴撹鑼僝(docs/team/project-governance.md)
- [妯″瀷瀹為獙璁板綍妯℃澘](docs/model/experiment-record-template.md)
- [妯″瀷浼樺寲 Playbook](docs/model/model-optimization-playbook.md)
- [姝婚奔鏁版嵁闆嗛€夋嫨涓庣淮鎶よ鑼僝(docs/datasets/dead-fish-dataset-selection.md)
- [宸ヤ綔鎶ュ憡褰掓。](docs/reports/README.md)
- [闃舵姹囨€?鍛ㄦ姤瑙勮寖](docs/summaries/README.md)
- [鍏变韩 skills 鐩綍](skills/README.md)

## 褰撳墠鑼冨洿

- 涓氬姟搴旂敤锛歍ypeScript monorepo锛沇eb 鍓嶇鍜屼笟鍔?API銆佷换鍔＄紪鎺掋€佸叡浜被鍨嬬粺涓€浣跨敤 TypeScript銆?- Agent锛堝彲閫夛級锛氬彧鏈夐渶瑕佽嚜鐒惰瑷€鎶ュ憡瑙ｈ銆侀棶绛旀垨娴佺▼缂栨帓鏃讹紝鎵嶅鍔犵嫭绔?Java 21 + Spring Boot + Spring AI 鏈嶅姟銆?- 妯″瀷杩愯鏃讹細`services/model-service`锛圥ython worker锛宱nnxruntime CPU锛夎礋璐ｈ棰戞帰娴?鎶藉抚銆佸崄绫婚奔绉嶅疄渚嬪垎鍓诧紙seg-002-fish10锛夈€佺収鐗囨壒娆￠€愬紶鍒嗗壊銆佹帺鐮?楸肩鏍囩鍙犲姞涓庣粨鏋勫寲鎶ュ憡鍥炲～锛涙椿姝诲垎绫绘潈閲嶅凡鍏ュ簱浣嗚繍琛屾椂灏氭湭鎺ュ叆锛岃窡韪拰 GPU 鎺ㄧ悊浠嶄负鍚庣画鑳藉姏锛堝仴搴风姸鎬佷粛浠?`uncertain` + `limitations` 濡傚疄鏍囨敞锛夈€?- 璁よ瘉锛欽WT + 鐢ㄦ埛鍚?瀵嗙爜 + 鍥惧舰楠岃瘉鐮侊紱宸插疄鐜伴偖绠遍獙璇佺爜娉ㄥ唽/鐧诲綍锛岀湡瀹?SMTP 闇€鍦ㄩ儴缃茬幆澧冮厤缃€?- 妯″瀷璧勪骇锛氶粯璁?`seg-002-fish10`锛圤NNX 鍙儴缃诧級锛沗cls-exp006-seed0` 娲绘鍒嗙被锛坧t/ONNX/model card锛岃繍琛屾椂鏈帴鍏ワ級锛涙綐绂规亽 `seg_pan` 鎻愪緵 E0/E1 姘翠笅閫€鍖栧寮哄€欓€夋潈閲嶏紙pt + model card锛孍1 闇€鍏堝鍑?ONNX锛夛紱det-008 涓哄崄绫绘娴嬫渶缁堥€夊瀷锛堥渶瀵煎嚭 ONNX锛夈€?- 妯″瀷閫夋嫨锛堣鍒掞級锛氬悗绔壂鎻?`model.card.json`锛屼换鍔″垱寤烘椂閫夋嫨 seg/det/cls 妯″瀷骞跺睍绀哄悕绉般€佹寚鏍囥€佹暟鎹彛寰勫拰闄愬埗锛涘綋鍓嶄粛鏄崟妯″瀷榛樿閮ㄧ讲銆?- 璁粌锛欰utoDL + Conda + Python锛涙繁搴﹀涔犺缁冨拰 GPU 鎺ㄧ悊淇濈暀 Python锛屼笉寮鸿鏀规垚 TypeScript銆?- 璇︾粏鎶ュ憡锛氬湪妫€娴?鍒嗗壊缁撴灉涔嬩笂鎻愪緵鍍忕礌灏哄銆佺浉瀵圭敾闈㈤暱杈?闈㈢Н銆佹寜绫诲埆灏哄鏄庣粏锛涙病鏈夌浉鏈烘爣瀹氭垨鏅繁鏍℃鏃朵笉杈撳嚭鍘樼背/浣撻噸绛夌墿鐞嗗昂瀵搞€?
褰撳墠浠撳簱宸茬粡鍖呭惈鍓嶅悗绔彲杩愯鐨勫熀纭€妗嗘灦 + 鍙湰鍦拌仈璋冪殑 Python 鎺ㄧ悊 worker锛氫笂浼犺棰戞垨鐓х墖鎵规銆佸垱寤哄垎鏋愪换鍔″悗锛寃orker 浼氶鍙栦换鍔″苟鍥炲～鐪熷疄妫€娴嬫姤鍛婁笌甯︽爣娉ㄨ棰?閫愬紶鏍囨敞鍥撅紱娌℃湁閮ㄧ讲 worker 鏃朵换鍔′細鍋滃湪 `QUEUED`锛屼笉浼氫吉閫犳帹鐞嗙粨鏋溿€?
寤鸿鐨勫悗缁洰褰曪細

```text
apps/web/                 # React + Vite + TypeScript
apps/api/                 # NestJS/Fastify + TypeScript
packages/contracts/       # 鍓嶅悗绔?妯″瀷濂戠害
services/model-service/   # Python worker锛歰nnxruntime 妫€娴?+ 鍙犲姞瑙嗛 + 鎶ュ憡锛堝凡瀹炵幇锛?services/agent-service/   # 鍙€夛細Java + Spring AI
training/                 # Python 璁粌宸ョ▼
```

## 鏈湴鍚姩鍩虹妗嗘灦

鍓嶇疆鐜锛歂ode.js 22+銆乸npm 10+銆傞」鐩娇鐢?pnpm workspace锛屼笉瑕佸湪瀛愮洰褰曞崟鐙垵濮嬪寲鍙︿竴濂楀寘绠＄悊鍣ㄣ€?
### 涓€閿惎鍔紙鎺ㄨ崘锛?
Windows 鐢?`scripts/dev.ps1`锛孡inux/macOS/WSL 鐢?`scripts/dev.sh`銆傝剼鏈細鎸夐『搴忥細妫€鏌?node/pnpm 鈫?鐢熸垚 `.env`锛堣嚜鍔ㄥ～ MySQL 瀵嗙爜鍜岄殢鏈?JWT 瀵嗛挜锛夆啋 鍚姩/澶嶇敤 MySQL 瀹瑰櫒 鈫?瀹夎渚濊禆 鈫?寤鸿〃涓庣瀛?鈫?缂栬瘧鍚庣 鈫?鍚屾椂鍚姩鍚庣锛?001锛夈€佸墠绔紙5173锛夊拰 **Python 妯″瀷 worker**锛堣嚜鍔ㄦ娴嬭В閲婂櫒锛涙病鏈変緷璧栨椂鍙鍛婏級銆?
```powershell
# Windows锛氬墠鍚庣 + 妯″瀷 worker 涓€璧疯捣
.\scripts\dev.ps1
# 渚濊禆鍜屾暟鎹簱宸插氨缁椂鏈€蹇惎鍔?.\scripts\dev.ps1 -SkipInstall -SkipSeed
# 鍙捣涓€绔?/ 涓嶈嚜鍔ㄨ窇妯″瀷
.\scripts\dev.ps1 -ApiOnly
.\scripts\dev.ps1 -WebOnly
.\scripts\dev.ps1 -NoWorker
```

```bash
# Linux / macOS / WSL
./scripts/dev.sh
./scripts/dev.sh --skip-install --skip-seed
./scripts/dev.sh --api-only
./scripts/dev.sh --web-only
./scripts/dev.sh --no-worker
```

- 棣栭〉锛歚http://localhost:5173/`锛圔MF 娴锋磱棣栭〉锛孷ite 鐩存帴鏈嶅姟 `public/the-sea-we-breathe`锛屼笉闇€瑕侀澶栨瀯寤猴級
- 鐧诲綍锛歚http://localhost:5173/login`
- 鏃х増 igloo 棣栭〉锛歚http://localhost:5173/home.html`锛坙egacy 褰掓。锛屼笉鍦ㄤ富娴佺▼锛?- 鍓嶇锛歚http://localhost:5173`
- 鍚庣锛歚http://127.0.0.1:3001/api/v1/health`
- 鏁版嵁搴擄細榛樿 `127.0.0.1:3306`锛宒ocker 瀹瑰櫒鍚?`mysql-test`锛屽簱鍚?`fish`锛堝彲鐢?`MYSQL_CONTAINER` / `MYSQL_ROOT_PASSWORD` / `MYSQL_DATABASE` 鐜鍙橀噺瑕嗙洊锛?- 涓嶆兂鐢ㄨ剼鏈椂鐨勭瓑浠峰懡浠わ細`pnpm install` 鈫?`pnpm --filter @fish/api db:migrate` 鈫?`pnpm --filter @fish/api db:seed` 鈫?`pnpm dev`
- **鍚姩鏂瑰紡娌℃湁鍙樺寲**锛歚scripts/dev.ps1` / `scripts/dev.sh` / `pnpm dev` 閮藉彲浠ワ紱鏂板鐨?BMF 棣栭〉銆佷笁鏉¤矾绾块〉鍜岀櫥褰曢〉闈欐€佽祫婧愰兘鍦?`apps/web/public` 涓嬶紝Vite 鐩存帴鏈嶅姟锛屾病鏈夋柊澧?build 姝ラ銆?
### 娴锋磱棣栭〉涓庝笁鏉¤矾绾垮叆鍙ｏ紙BMF 鍙傝€冿級

棣栭〉 `/` 鐢?`apps/web/vite.config.ts` 鐨?`serve3dHome()` 鐩存帴杩斿洖 BMF 闀滃儚鐨?`the-sea-we-breathe/index.html`锛堜笉璧?React锛夛紱`/login`銆乣/register`銆乣/upload` 绛変粛璧?React SPA銆侭MF 鐨?HTML/CSS/theme.js/WebGL 璧勬簮鍦?`apps/web/public/the-sea-we-breathe/`銆?
- 棣栭〉鏄?BMF 娴锋磱鍦烘櫙锛?*鎵嬪姩**鐐?`Let's Begin` 杩涘叆锛涙粴鍒板簳 `DIVE IN` 璺冲埌 `/the-sea-we-breathe/journeys/` 鐨勪笁鏉¤矾绾块〉銆?- 涓夋潯璺嚎锛?*鍏绘畺鍦烘。妗?* `/farms`銆?*澶勭悊鍒嗘瀽绯荤粺锛堣棰戝伐浣滃彴锛?* `/upload`銆?*鎶ュ憡璁板綍** `/reports`銆傚崱鐗囦繚鐣?BMF 鍘熺敓 `journeysToJourney` 绮掑瓙杞満锛岃浆鍦哄悗鍏堝埌 `/login?next=妯″潡`锛岀櫥褰?娉ㄥ唽瀹屾垚鍚庡啀杩涘搴旀ā鍧楋紙娉ㄥ唽鍚屾牱淇濈暀 next锛夈€?- `/login`銆乣/register` 鍜屼笟鍔￠〉鑳屾櫙锛歚SceneBackground` 鐢ㄥ悓婧?iframe 鍔犺浇 BMF journey 椤?`?section=1`锛岄殣钘忓師绔?header/HUD/loader锛?*棣栨鐢ㄦ埛鐐瑰嚮**鏃舵妸杩欐鎵嬪娍杞粰鑳屾櫙 iframe 鍚姩 WebGL锛堟祻瑙堝櫒瑕佹眰鐢ㄦ埛鎵嬪娍锛夛紱涓嶅啀璁╃埗椤甸潰婊氬姩鑳屾櫙 iframe銆?- 鑳屾櫙鍒嗛厤锛氬吇娈栧満=BCH 娴峰哺銆佸伐浣滃彴/浠诲姟/璁板綍=SF 楸肩兢銆佹姤鍛?鐧诲綍=MPA 鐝婄憵銆?- 妯″潡涔嬮棿鐨勫垏鎹細`AppLayout` 鎷︽埅绔欏唴閾炬帴锛宎pp-shell 娣″嚭闇插嚭鑳屾櫙 iframe锛宍postMessage` 璁╄儗鏅?BMF 椤垫挱鏀惧師绔?`journeyToJourney` 姘存祦/绮掑瓙杞満锛岀害 2.4s 鍚庡啀鍒?React 璺敱銆?- 鏃х殑 igloo 3D 棣栭〉锛堝惈鐭冲ご/灞曞巺/棰楃矑楸硷級浠嶄繚鐣欏湪 `/home.html` 浣滀负 legacy 瀵圭収锛?*涓嶅湪涓绘祦绋嬩腑**锛涘師灞曞巺鍏ュ彛宸茬Щ闄ゃ€?- 浣撶Н绮掑瓙灞曞搧鐨勭儤鐒欒剼鏈紙`scripts/bake-fish-volumes.py`銆乣scripts/fish-volume-models/`锛変繚鐣欑粰 legacy 棣栭〉锛屼笉褰卞搷鏂扮殑娴锋磱棣栭〉銆?
### 涓氬姟椤甸潰锛圴2锛?
鐧诲綍鍚庝娇鐢ㄩ《閮ㄥ鑸紙`AppLayout`锛夊湪浠ヤ笅椤甸潰闂村垏鎹紱鎵€鏈夐〉闈㈠叡鐢?BMF 鍔ㄦ€佸満鏅儗鏅紝鍙充笂瑙掓湁銆岃繑鍥為椤点€嶃€?
| 椤甸潰 | 璺敱 | 涓昏鍔熻兘 | 涓昏鎺ュ彛 |
|---|---|---|---|
| 鎴戠殑鍏绘畺鍦?| `/farms` | 鍏绘畺鍦哄崱鐗囥€佸垱寤恒€佽繘鍏ヨ鎯?| `GET/POST /farms` |
| 鍏绘畺鍦鸿鎯?| `/farms/:id` | 妗ｆ缂栬緫銆佺収鐗囥€佹眹鎬绘寚鏍囥€佸吇娈栧缓璁€佹姤鍛婂綊妗?| `/farms/:id/{summary,advice,reports,photos}` |
| 瑙嗛宸ヤ綔鍙?| `/upload?farmId=` | 閫夊吇娈栧満 鈫?涓婁紶瑙嗛 鈫?寤轰换鍔★紝闅忓悗璺宠浆鍒嗘瀽绛夊緟椤?| `/videos`銆乣/analysis-jobs` |
| 鐓х墖宸ヤ綔鍙?| `/photos?farmId=` | 閫夊吇娈栧満 鈫?鍗曞浘/澶氬浘/ZIP 鈫?寤虹収鐗囧垎鏋愪换鍔★紝闅忓悗璺宠浆鍒嗘瀽绛夊緟椤?| `/photo-analysis`銆乣/analysis-jobs` |
| 鍒嗘瀽绛夊緟椤?| `/analysis/:jobId` | 瑙嗛/鐓х墖鍏辩敤锛氭殫鑹插叏灞?3D 楸肩兢 + 闆北鑳屾櫙銆佺湡瀹炶繘搴︽潯/闃舵銆佸畬鎴愬悗鐨勭粺璁′笌鎶ュ憡鍏ュ彛 | `GET /analysis-jobs/:id`銆乣/report` |
| 浠诲姟 | `/tasks`銆乣/tasks/:id` | 浠诲姟鍒楄〃锛堟帓闃?杩愯涓偣鍑荤洿鎺ヨ繘绛夊緟椤碉級銆乤ttempt銆佽棰戠粨鏋滆棰戞垨鐓х墖閫愬紶鏍囨敞鍥俱€佸畬鏁存姤鍛?| `/analysis-jobs/:id`銆乣/report`銆乣/result-photo/:name` |
| 璁板綍鑴婃煴 | `/records` | 鐩存帴鏀归€?activetheory.net 闀滃儚鐨勮剨鏌辩晫闈細姣忓潡灞忓箷鎾斁鎴戜滑涓€鏉″垎鏋?overlay 瑙嗛锛岀偣鍑昏繘鎶ュ憡 | `GET /reports`銆乣/analysis-jobs/:id/result-video` |
| 鎶ュ憡涓績 | `/reports` | 鎸夊叧閿瘝/鍏绘畺鍦?鐘舵€佹煡璇㈠巻鍙叉姤鍛?| `GET /reports` |
| 涓汉涓績 | `/profile` | 鏄剧ず鍚?鐢佃瘽銆佹垜鐨勫吇娈栧満銆佹渶杩戞姤鍛?| `GET/PATCH /users/me` |
| 绠＄悊鍚庡彴 | `/admin`锛堜粎 ADMIN锛?| 绯荤粺鎬昏銆佺敤鎴峰惎鍋溿€佸け璐ヤ换鍔￠噸璇?鍙栨秷 | `/admin/**` |

- 瑙嗛鍙互鎸傚埌鍏绘畺鍦猴紙`POST /videos` 鍙€?`farmId`锛夛紝鎶ュ憡褰掓。銆佹眹鎬讳笌寤鸿閮芥寜鍏绘畺鍦虹淮搴﹁仛鍚堬紱
- `/farms/:id/summary` 姹囨€昏棰?浠诲姟/鎶ュ憡鏁般€佹渶杩戞姤鍛婄殑骞冲潎鍗曞抚楸兼暟銆侀奔绉嶆瘮渚嬩笌鍋ュ悍鍒嗗竷锛?- `/farms/:id/advice` 鏄?*瑙勫垯鍖栧缓璁?*锛堟寜鏈€鏂版姤鍛婃寚鏍?+ 妗ｆ瀹屾暣搴︾敓鎴愶紝`basis` 鏄庣‘鍐欌€滈潪妯″瀷棰勬祴鈥濓級锛屽彲鐢ㄤ簬楗叉枡/瀵嗗害/宸℃鏂瑰悜锛?- 鏂板/淇敼鐨勫叡浜绾﹀湪 `packages/contracts/src/index.ts`锛屽悗绔璁¤ `docs/design/modules/backend-farms-v2.md`锛岄〉闈㈣璁¤ `docs/design/modules/web-pages-v2.md`銆?
### 鍒嗘瀽绛夊緟椤典笌璁板綍鑴婃煴锛圴2.1锛?
- **鍒嗘瀽绛夊緟椤?`/analysis/:jobId`**锛氫笂浼犺棰戞彁浜や换鍔″悗鑷姩璺宠浆锛涙殫鑹插叏灞忕晫闈㈤噷涓€缇?3D 浣庢ā楸煎湪棣栭〉鍚屾闆北鑳屾櫙鍓嶆父鍔紝娣辫壊杩涘害鏉＄洿鎺ョ粦瀹氫换鍔＄湡瀹?`progress` 涓?`stage`锛堥鍙栦换鍔?鈫?鎺㈡祴瑙嗛 鈫?鍔犺浇妯″瀷 鈫?閫愬抚妫€娴?鈫?鍙犲姞娓叉煋 鈫?鐢熸垚鎶ュ憡锛夛紝涓嬫柟鏄剧ず宸插鐞嗗抚鏁颁笌鑰楁椂锛涘畬鎴愬悗灞曠ず骞冲潎鍗曞抚楸兼暟銆佹娊甯ф暟銆佷富瑕侀奔绉嶃€佷笉纭畾妫€娴嬫暟锛屽苟缁欏嚭銆屾煡鐪嬪畬鏁存姤鍛?/ 鎵撳紑璁板綍鑴婃煴 / 缁х画涓婁紶銆嶏紱澶辫触/鍙栨秷涔熸湁瀵瑰簲鐘舵€佷笌鍥為€€鍏ュ彛銆?- **璁板綍鑴婃煴 `/records`**锛氭寜 web-craft-skill 娴佺▼鎶?activetheory.net 鐨?Work/鑴婃煴鐣岄潰**闀滃儚鍒版湰鍦板悗鐩存帴鏀归€?*锛坄apps/web/public/spine/`锛宨frame 鍔犺浇锛涗笉澶嶅埗鍘熺珯 preview/reel/music 瑙嗛锛夛細`records-bridge.js` 璇诲彇鎴戜滑鐨?`/api/v1/reports` 涓?result-video blob锛屾浛鎹㈠睆鍐呮枃妗堬紙瑙嗛/鍏绘畺鍦?鎸囨爣锛夛紝淇濈暀鍘熺珯铻烘棆銆佺浉鏈恒€佽剨鏌卞拰婊氬姩閫昏緫锛涚偣鍑诲睆骞曟墦寮€瀵瑰簲浠诲姟鎶ュ憡锛涙暣浣撳彔鍔犻洩灞卞喎钃濈櫧鑹茬郴锛岃剨鏌?灞忓箷淇濈暀鍘熸潗璐ㄩ鑹诧紱鍙充笂瑙掍繚鐣欏師绔欒嚜宸辩殑瀵艰埅锛屽彸渚у師鐢熸粴鍔ㄦ潯鍗宠繘搴︽潯锛屼笉鍐嶆湁鑷畾涔夎兌鍥娿€傞暅鍍?绗笁鏂圭礌鏉愪粎鏈湴瀛︿範瀵圭収锛岃瑙佹枃鏈€岀涓夋柟鍙傝€冪礌鏉愯鏄庛€嶃€傛敞鍏ヨ剼鏈?`records-bridge.js` 鐨勬簮鐮佹槸 `apps/web/src/spine/**` 鐨?TypeScript锛岀敤 `pnpm --filter @fish/web build:spine` 鐢熸垚鍗曟枃浠?IIFE 浜х墿锛涢暅鍍忚嚜甯︾殑 `app.*.js`/shader 鏄涓夋柟鍘嬬缉浜х墿锛屼繚鎸佸師 JS 涓嶅姩銆?- 璁捐璇存槑锛歚docs/design/modules/analysis-records-page.md`锛涘垎鏋愰〉楸兼ā鍨嬪湪 `apps/web/public/models/fish/*.glb`锛岀敤 `glb.ts` 鐩存帴瑙ｆ瀽銆乣FishSwimCanvas` 娓叉煋銆?
### 鐓х墖鎵归噺鍒嗘瀽锛圴2.2锛?
鐓х墖鍜岃棰戝叡鐢ㄥ悓涓€濂楀紓姝ヤ换鍔?attempt/鎶ュ憡閾捐矾锛屼笉鏂板鏁版嵁搴撹〃锛氫竴娆＄収鐗囨壒娆＄櫥璁颁负涓€鏉?`videos` 璧勪骇锛坄mimeType=application/x-fish-photo-batch`锛宍storageKey` 鎸囧悜 batch 鐩綍涓嬬殑 `manifest.json`锛夛紝浠诲姟缁х画鐢?`analysis_jobs.video_id` 鍏宠仈銆?
```text
/photos锛堢収鐗囧伐浣滃彴锛?  鈫?POST /api/v1/photo-analysis锛坒iles[]锛歫pg/jpeg/png/webp/zip锛涘彲閫?farmId锛?  鈫?钀界洏 uploads/photo-batches/<batchId>/ + manifest.json
  鈫?鍒涘缓 assets + analysis_jobs锛坧arameters.extra.mediaType=PHOTO锛?  鈫?worker claim锛坢ediaType=PHOTO + photos[]锛?  鈫?鍥剧墖閫愬紶妫€娴?/ ZIP 瑙ｅ帇鍚庨€愬紶妫€娴?  鈫?results/<jobId>/<attemptId>/photos/<index>.jpg + report.json锛坧hotos[]锛?  鈫?/analysis/:jobId 绛夊緟椤靛鐢ㄨ棰戣繘搴﹂〉 鈫?/tasks/:jobId 灞曠ず閫愬紶鏍囨敞鍥句笌鎶ュ憡
```

- 鍓嶇锛歚apps/web/src/pages/PhotoUploadPage.tsx`銆乣PhotoGallery.tsx`锛涘崟鍥?澶氬浘/ZIP 閮芥敮鎸侊紝鍗曟枃浠?鈮?5MB銆佷竴娆?鈮?0 涓枃浠讹紱
- 鍚庣锛歚apps/api/src/photo-analysis/`锛涜繑鍥?`{ asset, job }`锛屾姤鍛婇噷鐨勯€愬紶鏍囨敞鍥鹃€氳繃 `GET /api/v1/analysis-jobs/:id/result-photo/:name` 閴存潈涓嬪彂锛?- 妯″瀷鏈嶅姟锛歚services/model-service/model_service/photo_pipeline.py`锛涙姤鍛婁繚鎸?`report-1.0` 骞舵柊澧炲彲閫?`mediaType=PHOTO` / `photos[]`锛宍counts.averageFishPerFrame` 琛ㄧず骞冲潎姣忓紶鐓х墖楸兼暟锛宍trackCount` 鍥哄畾 0锛堢収鐗囨病鏈夎建杩硅涔夛級锛宍health` 浠嶅叏閮ㄨ `uncertain`锛?- 璁捐鏂囨。锛歚docs/design/photo-analysis.md`銆?
### 鏈湴璺戦€氫竴娆＄湡瀹炲垎鏋愶紙Python worker锛?
`dev.ps1` / `dev.sh` 浼?*鑷姩妫€娴嬪苟鍚姩**妯″瀷 worker锛堣剼鏈笉鍐嶇‖缂栫爜鏌愬彴鏈哄櫒鐨?DSH Python 璺緞锛涚敤 `MODEL_SERVICE_PYTHON` 鎴?PATH 閲岀殑 `python`/`python3` 鎸囧畾瑙ｉ噴鍣級锛氭祻瑙堝櫒閲屼笂浼犺棰戝悗锛屼换鍔′細浠?`QUEUED` 鑷姩鍙樻垚 `RUNNING 鈫?SUCCEEDED`锛屽垎鏋愮瓑寰呴〉鐨勮繘搴︽潯闅忎箣鎺ㄨ繘銆傚鏋滀笂浼犲悗涓€鐩村仠鍦?0% 涓斾换鍔＄姸鎬佹槸鈥滄帓闃熶腑鈥濓紝璇存槑 worker 娌″湪璺戯紝妫€鏌ュ惎鍔ㄦ棩蹇楅噷鐨?Python 渚濊禆璀﹀憡銆?
渚濊禆锛歅ython 3.11+銆?umpy`銆乣Pillow`銆乣onnxruntime`銆乣imageio-ffmpeg`锛坧ip 鑷甫 ffmpeg锛屾棤闇€绯荤粺瀹夎锛夈€?
```powershell
# 1) 瀹夎渚濊禆锛堟湰鏈烘祴璇曠敤 DSH 鑷甫 Python锛屼篃鍙敤 venv锛?$py = "D:\tools\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe"
& $py -m pip install -i https://pypi.org/simple -r services/model-service/requirements.txt

# 2) 姝ｅ父鐢?dev.ps1 鍚姩鍗冲彲锛堜細鑷姩鎷夎捣 worker锛夛紱
#    涔熷彲浠ユ墜鍔ㄥ父椹伙細Set-Location services/model-service; & $py -m model_service.run_worker
#    鎴栧彧棰嗕竴涓换鍔″鐞嗗畬閫€鍑猴細& $py -m model_service.run_worker --once
#    鎸囧畾瑙ｉ噴鍣細$env:MODEL_SERVICE_PYTHON = $py; .\scripts\dev.ps1

# 3)锛堝彲閫夛級涓嶇粡杩囧悗绔殑绂荤嚎鍗曡棰戞祴璇?& $py -m model_service.run_once --video "D:\path\sample.mp4" --out-dir test-output/offline
```

- 妯″瀷鏉冮噸锛歚training/modules/segmentation/weights/seg-002-fish10/best.onnx`锛堝崄绫诲疄渚嬪垎鍓层€?40脳640 杈撳叆锛涙ā鍨嬪崱鍚岀洰褰曪級锛?- 鎶ュ憡濂戠害锛歚report-1.0`锛宍health` 鐩墠鍏ㄩ儴 `uncertain`锛坄cls-exp006-seed0` 鏉冮噸宸插叆搴擄紝浣?model-service 灏氭湭鎺ュ叆锛夈€佹棤璺熻釜锛坄trackCount=0` 骞跺湪 `counts.note` 璇存槑锛夈€佸昂瀵稿彧鏈?pixel锛?- 璇︾粏璇存槑锛歚services/model-service/README.md`銆乣services/model-service/EVIDENCE.md`銆乣docs/design/modules/model-service-runtime.md`锛?- 鏈嶅姟绔崟娴嬶細`cd services/model-service && python -m unittest discover -s tests -v`銆?

```powershell
# Windows 鐢ㄦ埛鍙厛鎶?pnpm 鐨勪緷璧?store 鍜屽厓鏁版嵁缂撳瓨鏀惧埌 D 鐩橈紱璺緞鎸夋湰鏈虹鐩樿皟鏁淬€?pnpm config set store-dir D:\\pnpm-store
pnpm config set cache-dir D:\\pnpm-cache

pnpm install
pnpm dev
```

濡傛灉瀹夎鏃堕亣鍒伴暅鍍忚繛鎺ラ噸缃紝鍙彧瀵规湰娆″畨瑁呭垏鎹?npm 瀹樻柟婧愶細

```powershell
pnpm install --registry=https://registry.npmjs.org
```

`store-dir` 鍜?`cache-dir` 鏄?pnpm 鐨勫叏灞€閰嶇疆锛屼笉浼氭妸涓汉鏈哄櫒璺緞鎻愪氦鍒颁粨搴擄紱`pnpm-lock.yaml` 鐢ㄤ簬鍥哄畾渚濊禆鐗堟湰锛屾甯告儏鍐典笅搴斾娇鐢?`pnpm install --frozen-lockfile` 瀹夎銆?
- Web锛歚http://localhost:5173`
- API锛歚http://localhost:3001/api/v1/health`

### 鏁版嵁搴撲笌鏈湴鐜

鍚庣宸插垏鍒?MySQL锛圱ypeORM + 鎵嬪啓杩佺Щ锛夈€傛湰鍦板彲浠ョ敤 docker 璧蜂竴涓?MySQL 8锛?
```powershell
docker run -d --name mysql-test -p 3306:3306 -e MYSQL_ROOT_PASSWORD=123456 -e MYSQL_DATABASE=coursedb mysql:8.0
docker exec mysql-test mysql -uroot -p123456 -e "CREATE DATABASE IF NOT EXISTS fish CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"
```

澶嶅埗 `.env.example` 涓?`.env`锛堝凡琚?`.gitignore` 蹇界暐锛岀姝㈡彁浜ょ湡瀹炲瘑鐮侊級锛屾寜鏈満鎯呭喌璋冩暣鍚庢墽琛岋細

```powershell
pnpm --filter @fish/api db:migrate   # 寤鸿〃
pnpm --filter @fish/api db:seed      # 鍒涘缓绠＄悊鍛樿处鍙凤紙榛樿 admin / ChangeMe123!锛岀櫥褰曞悗绔嬪埢鏀瑰瘑鐮侊級
pnpm dev                             # 鍚姩 web + api
```

- `apps/api` 鐨勫紑鍙戣剼鏈槸 `tsc --watch` + 
ode --watch`锛屼笉鐢?`tsx`锛歟sbuild 涓嶆敮鎸?`emitDecoratorMetadata`锛孨est 渚濊禆娉ㄥ叆浼氭嬁涓嶅埌鏋勯€犲嚱鏁扮被鍨嬨€?- `packages/contracts` 鐨?`exports` 鎸囧悜 `dist`锛屾墍浠?`pnpm build`/`pnpm dev` 鍓嶉渶瑕佸厛鏋勫缓 contracts锛沗pnpm typecheck` 鍜?`pnpm dev` 宸叉寜椤哄簭澶勭悊銆?- 涓婁紶鐨勫師濮嬭棰戝啓鍒?`STORAGE_DIR/uploads/`锛寃orker 浜х墿鍐欏埌 `STORAGE_DIR/results/<jobId>/<attemptId>/`锛屼袱鑰呴兘鍦?`.gitignore` 鍐呫€?
楠岃瘉鍛戒护锛?
```powershell
pnpm test
pnpm typecheck
pnpm build
```

鐩墠宸叉彁渚涳細鍏变韩 Zod 濂戠害銆丣WT 鐧诲綍娉ㄥ唽鏀瑰瘑銆佸浘褰㈤獙璇佺爜/閭楠岃瘉鐮佽璇併€佽棰戜笂浼犺惤鐩樹笌 Range 涓嬭浇銆佸垎鏋愪换鍔＄姸鎬佹満涓?attempt銆佹姤鍛婃煡璇€佺鐞嗗憳鎺ュ彛锛堢敤鎴?浠诲姟/妯″瀷鐗堟湰/绯荤粺鎽樿锛夈€丳ython worker 鍐呴儴鍗忚锛堥鍙栥€佹帰娴嬨€佽繘搴︺€佺粨鏋滐級銆傛ā鍨嬫帹鏂凡鐢?`services/model-service` 瀹炵幇锛屽崗璁 [docs/design/model-service-protocol.md](docs/design/model-service-protocol.md)锛涙ā鍨嬮€夋嫨/澶氭ā鍨嬭矾鐢便€乧ls 閮ㄧ讲鍜岃窡韪粛灞炰簬鍚庣画鑳藉姏銆?
## 绗笁鏂瑰弬鑰冪礌鏉愯鏄?
`apps/web/public/assets/` 閲岀殑 3D 鍦烘櫙銆佺汗鐞嗐€侀煶棰戠瓑绱犳潗鏉ヨ嚜绗笁鏂圭珯鐐?igloo.inc 鐨勫叕寮€椤甸潰锛屼粎鐢ㄤ簬鏈」鐩涔犱笌鏈湴鍘熷瀷瀵圭収锛涜繖浜涚礌鏉愮殑鐗堟潈褰掑師绔欑偣鎵€鏈夛紝涓嶅簲琚綋浣滄湰浠撳簱鍙啀鍒嗗彂鐨勮祫浜э紝涔熶笉浠ｈ〃瀵瑰師绔欑偣鍋氫换浣曟巿鏉冨０鏄庛€傝嫢瑕佸澶栧彂甯冩垨鍟嗙敤锛岄渶瑕佹浛鎹负鑷湁绱犳潗銆?
`apps/web/public/assets/hints/` 閲岀殑鐪肩潧/閽荤煶/绯栨灉/楠烽珔璐寸焊瑁佽嚜 [lusion.co](https://lusion.co/) 棣栭〉鍏紑鐨勮创绾稿浘闆嗭紙淇濈暀鍘熷 atlas 涓庢潵婧愯鏄庯級锛屽悓鏍蜂粎鐢ㄤ簬鏈湴瀛︿範/婕旂ず锛涚増鏉冨綊鍘熺珯鐐癸紝瀵瑰鍙戝竷鎴栧晢鐢ㄩ渶鏇挎崲涓鸿嚜鏈夋垨宸叉巿鏉冪礌鏉愩€傜澶翠娇鐢?Openclipart 鐨?Comic Arrow锛圕C0锛屽凡閲嶆柊鐫€鑹蹭负鐏扮櫧锛夎创鍥撅紝涓嶆槸鏈」鐩嚜缁橈紱CLICK HERE 浣跨敤 Luckiest Guy 瀛椾綋锛圓pache-2.0锛岀粡 Fontsource 涓嬭浇锛夛紱CLICK HERE 鏍囩涓庡姩鎬佸畾浣嶉€昏緫涓烘湰椤圭洰鑷啓銆?
`apps/web/public/spine/`锛堢害 30MB锛夋槸 `https://activetheory.net/` 鍏紑椤甸潰鐨勬湰鍦伴暅鍍?+ Fish Vision 鏀归€狅紙`records-bridge.js`銆佹敼杩囩殑 `index.html`/shader 甯搁噺銆佽ˉ鎶撶殑鍦烘櫙璐村浘锛夛紝鎸夌敤鎴疯姹傜敤浜庛€岃褰曡剨鏌便€嶅姛鑳介〉鐨勫鐓т笌鏈湴鍘熷瀷銆傞暅鍍忎腑**涓嶅寘鍚?*鍘熺珯 preview/reel/music 瑙嗛锛涘師绔欏瓧浣撱€佺潃鑹插櫒銆佽创鍥惧悓鏍蜂粎鏈湴瀛︿範瀵圭収锛岀増鏉冨綊鍘熺珯鐐癸紝涓嶆瀯鎴愬啀鍒嗗彂鎺堟潈锛屽澶栧彂甯冨墠闇€鏇挎崲涓鸿嚜鏈夌礌鏉愩€傛垜浠柊澧炵殑鏄?bridge 鏁版嵁娉ㄥ叆閫昏緫銆侀洩灞辫壊绯昏鐩栧眰銆侀〉闈㈡枃妗堜笌鎴戜滑鑷繁鐨?overlay 瑙嗛锛堟潵鑷湰椤圭洰鍒嗘瀽浠诲姟锛夈€?
鎴戜滑鑷繁鏂板鐨勫唴瀹瑰寘鎷細浣撶Н绾圭悊 `apps/web/public/assets/images/volumes/fish_*.ktx2`锛堢敱 `scripts/bake-fish-volumes.py` 浠庢湰鍦伴奔妯″瀷鐑樼剻锛夈€乣App3D-fish40.js`銆乣index-fish40.js`銆乣index-fish-shared.js`銆乣home.html` 涓?`fish-entry.js` 鐨勬敼鍔ㄣ€乣scripts/fish-volume-models/` 涓嬬殑楸兼ā鍨嬶紙鏉ユ簮瑙佽鐩綍 README锛夈€?
## 鏂版垚鍛樹娇鐢ㄦ柟寮?
鏈粨搴撲笉浣跨敤鏂扮殑澶栭儴鏂囨。骞冲彴锛涢渶姹傘€佽璁°€佸疄楠屽拰宸ヤ綔鎶ュ憡閮戒互 Markdown 褰㈠紡鎻愪氦鍒?GitHub銆?
### 1. 鑾峰彇浠撳簱

鏈変粨搴撳啓鏉冮檺鐨勬垚鍛橈細

```powershell
git clone https://github.com/cheng180/fish.git
cd fish
```

娌℃湁鍐欐潈闄愮殑鎴愬憳鍏?Fork `cheng180/fish`锛屽啀 clone 鑷繁鐨?fork锛?
```powershell
git clone https://github.com/<your-account>/fish.git
cd fish
git remote add upstream https://github.com/cheng180/fish.git
```

鏃犺鏄?clone 瀹樻柟浠撳簱杩樻槸 fork锛岄兘涓嶈兘鐩存帴鍚?`main` 鎺ㄩ€併€?
### 2. 鍔犺浇瀵瑰簲 skill

鎵€鏈夋垚鍛樺浐瀹氬姞杞戒袱涓?required skill锛歚fish-project-governance` 鍜?`fish-documentation`銆備箣鍚庡彧鍔犺浇鑷繁璐熻矗鐨勬ā鍧?skill锛涗笉瑕佹妸鎵€鏈?skill 涓€娆℃€у姞杞姐€?
| 宸ヤ綔鍐呭 | 鍔犺浇 skill | 涓昏鏂囨。 |
|---|---|---|
| 鎵€鏈変汉锛欼ssue銆佸垎鏀€丳R銆佹姤鍛?| `required/fish-project-governance` + `required/fish-documentation` | `docs/team/`銆乣docs/reports/` |
| 娼樼鎭掋€佸鐎氶晣銆佸垬娴╂磱锛氭暟鎹泦銆佽缁冦€佹帹鐞嗗拰妯″瀷浜や粯 | `deep-learning/fish-deep-learning` | `docs/datasets/`銆乣docs/model/`銆乣docs/design/` |
| 绋嬮箯鐐滐細TypeScript 椤甸潰 | `owner-only/fish-frontend` | `docs/requirements/`銆乣docs/design/` |
| 绋嬮箯鐐滐細TypeScript API 鍜屼换鍔＄紪鎺?| `owner-only/fish-backend` | `docs/design/` |
| 绋嬮箯鐐滐細娴嬭瘯銆侀儴缃插拰鍙戝竷 | `owner-only/fish-testing-deployment` | `docs/requirements/`銆乣docs/team/` |

濡傛灉瀹夸富涓嶄細鑷姩鍙戠幇浠撳簱鍐呯殑 skill锛屽彲灏嗗搴旂洰褰曞鍒跺埌鏈満 Agent Skills 鏍圭洰褰曘€俉indows PowerShell 绀轰緥锛?
```powershell
$skillRoot = Join-Path $env:USERPROFILE '.codex\skills'
New-Item -ItemType Directory -Force $skillRoot | Out-Null
Copy-Item .\skills\required\fish-project-governance $skillRoot -Recurse -Force
Copy-Item .\skills\required\fish-documentation $skillRoot -Recurse -Force
Copy-Item .\skills\deep-learning\fish-deep-learning $skillRoot -Recurse -Force
# 绋嬮箯鐐滄寜浠诲姟棰濆澶嶅埗 owner-only 涓嬬殑 skill锛屼笉瑕佹眰妯″瀷鎴愬憳澶嶅埗
# Copy-Item .\skills\owner-only\fish-frontend $skillRoot -Recurse -Force
# Copy-Item .\skills\owner-only\fish-backend $skillRoot -Recurse -Force
# Copy-Item .\skills\owner-only\fish-testing-deployment $skillRoot -Recurse -Force
```

鍙鍒跺綋鍓嶅伐浣滈渶瑕佺殑 skill锛泂kill 鏇存柊鍚庨噸鏂颁粠浠撳簱鍚屾锛屼笉鍦ㄦ湰鏈虹鑷淮鎶ゅ彟涓€浠借鍒欍€?
### 3. 鏍囧噯宸ヤ綔娴佺▼

1. 鍏堝垱寤?Issue锛氬啓娓呰儗鏅€佺洰鏍?闈炵洰鏍囥€佸奖鍝嶆ā鍧椼€侀獙鏀舵潯浠躲€佷緷璧栧拰椋庨櫓銆?2. 涓汉鍒嗘敮浠庢渶鏂?`main` 鍒涘缓锛堟墍鏈変汉涓€鑷达級锛氭ā鍨嬬粍鍒嗘敮鍚嶅甫妯″潡浠ｅ彿 `train/cls-*`锛堜簩鍒嗙被锛夈€乣train/det-*`锛堝崄绫婚奔绉嶇洰鏍囨娴嬶級銆乣train/seg-*`锛堝崄绫婚奔绉嶅疄渚嬪垎鍓诧級銆乣train/underwater-*`锛堟按涓嬫暟鎹級锛屽叾浠栨ā鍧楃敤 `feat/`銆乣fix/`銆乣docs/`銆傜ず渚嬶細`feat/123-video-upload`銆乣train/cls-ras-mortdb-baseline`銆乣docs/125-dataset-report`銆俙model/framework` 宸插綊妗ｅ彧璇伙紝涓嶅啀浣滀负璧风偣銆?3. 鎸夊伐浣滆捣濮嬫棩鏈熴€佸鍚嶅拰宸ヤ綔鍐呭鍒涘缓鎶ュ憡鐩綍锛?
   ```text
   docs/reports/YYYY-MM-DD-濮撳悕-宸ヤ綔鍐呭/
   鈹溾攢 宸ヤ綔鎶ュ憡.md
   鈹溾攢 evidence-01-椤甸潰鎴栧懡浠?png
   鈹斺攢 evidence-02-缁撴灉鎴栨棩蹇?png
   ```

4. 鍔犺浇瀵瑰簲 skill锛屾寜闇€姹?璁捐鏂囨。涓殑鎺ュ彛鍜岄獙鏀舵爣鍑嗗伐浣溿€?5. 鏈湴楠岃瘉骞舵妸鍛戒护銆佺粨鏋溿€丳NG 鎴浘/瑙嗛銆佹ā鍨嬬増鏈垨鏁版嵁闆嗙増鏈啓鍏ユ姤鍛婂拰 PR銆傛埅鍥惧拰 `宸ヤ綔鎶ュ憡.md` 蹇呴』鏀惧湪鍚岀骇鐩綍锛涙病鏈夋埅鍥惧伐鍏锋椂鍙互璁?Agent 鍗忓姪鎴浘锛屾彁浜ゅ墠鐢辩淮鎶よ€呮鏌ュ苟娓呯悊鏁忔劅淇℃伅銆?6. 鎺ㄩ€佷釜浜哄垎鏀紝鍒涘缓 PR锛屽叧鑱?Issue锛岄個璇峰搴旀ā鍧楁垚鍛?Review銆?7. 淇 Review 鎰忚锛涚敱浠撳簱缁存姢鑰呭悎骞跺埌 `main`锛岄獙璇佸畬鎴愬悗鍐嶅叧闂?Issue銆?
### 4. 涓嶅厑璁哥殑鎿嶄綔

- 鐩存帴鎺ㄩ€佹垨鐩存帴淇敼 `main`銆?- 鎶婂瘑鐮併€乀oken銆丼SH 绉侀挜銆佺敤鎴疯棰戙€佹暟鎹泦鍘嬬缉鍖呮垨妯″瀷鏉冮噸鎻愪氦鍒颁粨搴撱€?- 鐢ㄢ€滄晥鏋滄洿濂解€濃€滃凡缁忓畬鎴愨€濈瓑娌℃湁鍛戒护鍜屾暟鎹敮鎾戠殑鎻忚堪鏇夸唬楠岃瘉璇佹嵁銆?- 鐢ㄦ柊鐨勫閮ㄦ枃妗ｅ钩鍙版浛浠ｆ湰浠撳簱鐨勯渶姹傘€佽璁°€佸疄楠屽拰宸ヤ綔鎶ュ憡銆?

