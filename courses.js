// 課程可先提供影片，再補上片段筆記與章節。
const courses = [
  {
    id: 'python-intro', category: '程式設計', title: 'Python 零基礎新手入門',
    description: '從安裝 Python 開始，練習變數、條件判斷、清單和迴圈。',
    provider: 'PAPAYA 電腦教室',
    episodes: [
      {
        title: '基本簡介與安裝',
        youtubeId: 'zD7dXqE-VVA',
        questions: [
          { text: 'Python官網在哪？', answer: 'Python 的官方網站是', link: 'https://www.python.org/', time: '00:22',
            sourceTime: '00:25', keywords: ['官網', '官方網站', '網址', 'python.org'] },
          { text: '在 Python 官網哪裡可以選擇 Windows 或 Mac 版本？', answer: '打開官網上方的「Downloads」選單。使用 Windows 的同學選「Windows」，使用 Mac 的同學選「macOS」。', time: '00:29',
            keywords: ['下載', 'windows', 'mac', 'downloads', '版本'] }
        ]
      },
      {
        title: '變數與資料型態', youtubeId: 'eUNHOcw-2MA', captionLanguage: 'zh-TW',
        questions: [
          { text: '變數名稱可以用數字開頭嗎？', answer: '不可以。例如 age2 可以當變數名稱，2age 則會出錯。', time: '00:52', keywords: ['數字開頭', '變數命名'] },
          { text: '怎麼讓使用者輸入自己的姓名？', answer: '用 input() 顯示提示並接收文字，例如 name = input("請輸入姓名：")。輸入的姓名會存進 name。', time: '04:30', keywords: ['姓名', 'input', '使用者輸入'] }
        ],
        chapters: [
          { text: '開場介紹', time: '00:00', keywords: ['開場'] },
          { text: '變數命名規則', time: '00:40', keywords: ['命名', '變數名稱', '變數取名'] },
          { text: '建立算式', time: '01:27', keywords: ['算式', '運算式'] },
          { text: '資料型態', time: '02:36', keywords: ['資料型態', '資料類型', '資料型別'] },
          { text: 'Input 語法', time: '04:24', keywords: ['input', '讀取輸入', '鍵盤輸入'] },
          { text: '串接文字', time: '05:09', keywords: ['串接', '文字相連', '字串連接'] },
          { text: '資料型態轉換', time: '05:33', keywords: ['型態轉換', '型別轉換', '轉成整數', '轉換'] }
        ]
      },
      {
        title: 'IF 條件判斷式', youtubeId: 'onrMi-D7lvY', captionLanguage: 'zh-TW',
        questions: [
          { text: '比較兩個值是否相等，要用 = 還是 ==？', answer: '用 == 比較，例如 price == 500。單一個 = 用來指定變數的值，例如 price = 500。', time: '01:06', keywords: ['相等', '等於', '=='] },
          { text: '為什麼 if 底下的程式碼要縮排？', answer: '縮排表示這些指令屬於 if 的區塊。條件成立時，Python 才會執行這個區塊裡的指令。', time: '03:30', keywords: ['縮排', '區塊'] }
        ],
        chapters: [
          { time: '00:00', text: '用布林值表示真假', keywords: ['布林', 'boolean', 'true', 'false'] },
          { time: '02:25', text: '用 if 判斷條件', keywords: ['條件', 'if'] },
          { time: '04:51', text: '在 if 裡再做一次判斷', keywords: ['巢狀', 'nestedif'] },
          { time: '06:02', text: '用 elif 加入其他條件', keywords: ['elif', '多重條件'] }
        ]
      },
      {
        title: 'List 清單（串列）', youtubeId: '8UHmhfnUIRo', captionLanguage: 'zh-TW',
        questions: [
          { text: '怎麼取出學生清單中的第一個名字？', answer: '第一個項目的索引是 0。假設清單叫做 students，就用 students[0] 取出第一個名字。', time: '00:59', keywords: ['第一個', '索引', '編號'] },
          { text: '要把一位新同學加到清單最後面，可以用什麼方法？', answer: '呼叫清單的 append() 方法，例如 students.append("小美")，就會把小美加到最後面。', time: '03:39', keywords: ['append', '新同學', '最後面'] }
        ],
        chapters: [
          { time: '00:00', text: '讀取清單裡的資料', keywords: ['清單', '串列', 'list', '索引'] },
          { time: '01:45', text: '比較字串和清單', keywords: ['字串', '文字'] },
          { time: '02:50', text: '更改清單中的值', keywords: ['修改', '更改'] },
          { time: '03:35', text: '加入新的清單項目', keywords: ['新增', '加入', 'append'] },
          { time: '04:02', text: '刪除項目與檢查資料是否存在', keywords: ['刪除', '存在', '移除'] },
          { time: '05:09', text: '用清單管理學生成績', keywords: ['成績', '學生'] }
        ]
      },
      {
        title: 'For Loop（迴圈）', youtubeId: 'uTBXt6F37_s', captionLanguage: 'zh-TW',
        questions: [
          { text: '怎麼讓 for 迴圈提早結束？', answer: '在要停止的條件成立時執行 break。這一層迴圈會立刻結束，後面的項目也不會再處理。', time: '01:27', keywords: ['break', '提早結束', '中斷'] },
          { text: '只想跳過一個餐點，還要繼續看後面的餐點，該用什麼？', answer: '用 continue 跳過這一輪剩下的指令，迴圈會繼續處理下一個餐點。', time: '01:35', keywords: ['continue', '跳過', '下一個餐點'] }
        ],
        chapters: [
          { time: '00:00', text: '用 for 迴圈重複執行程式', keywords: ['迴圈', 'for', 'loop'] },
          { time: '01:12', text: '用 break 與 continue 控制迴圈', keywords: ['break', 'continue', '中斷', '跳過'] },
          { time: '01:52', text: '把一個 for 迴圈放進另一個迴圈', keywords: ['巢狀', 'nestedfor'] },
          { time: '02:41', text: '使用賦值運算子', keywords: ['賦值', '運算子', '運算符'] },
          { time: '03:52', text: '用 range 指定數字範圍', keywords: ['range', '數列', '範圍'] },
          { time: '04:29', text: '練習設計密碼登入流程', keywords: ['密碼', '登入'] }
        ]
      }
    ]
  },
  {
    id: 'canva', category: '數位設計', title: 'Canva 設計入門',
    description: '從範本、影像與配色開始，練習用 Canva 製作文件、簡報、影片和網站。',
    episodes: [
      {
        title: 'Canva 從零開始讓你製圖、文件、簡報、影片、網站通通一手包辦！',
        youtubeId: 'VA0n3SQ44gE',
        chapters: [
          { time: '00:00', text: 'Canva 簡介', keywords: ['canva', '簡介', '製圖', '設計工具'] },
          { time: '01:44', text: '範本搜尋與套用', keywords: ['範本', '模板', '搜尋', '套用', '版型'] },
          { time: '04:05', text: '影像去背與編輯', keywords: ['去背', '背景移除', '裁切', '影像編輯'] },
          { time: '05:41', text: '新增設計和頁面', keywords: ['新增設計', '新增頁面', '頁面', '尺寸'] },
          { time: '07:43', text: '浮水印製作', keywords: ['浮水印', '透明度', '品牌'] },
          { time: '10:14', text: '添加標題文字', keywords: ['標題', '文字', '字體', '文字編輯'] },
          { time: '12:08', text: '將作品套用不同配色組合', keywords: ['配色', '色票', '色彩', '風格'] }
        ]
      },
      {
        title: 'Canva [文件 + 簡報] 從零開始！',
        youtubeId: 'D_FFP8SFy34',
        chapters: [
          { time: '00:00', text: '文件基本編輯', keywords: ['文件', '文件編輯', '文字', '排版'] },
          { time: '01:57', text: '魔法文案工具', keywords: ['魔法文案', '寫作', '文案'] },
          { time: '03:02', text: '項目符號 & 數字編號', keywords: ['項目符號', '數字編號', '清單', '編號'] },
          { time: '04:20', text: '表格製作', keywords: ['表格', '欄列', '儲存格'] },
          { time: '05:47', text: '頁首製作', keywords: ['頁首', '頁眉'] },
          { time: '07:12', text: '分頁設定', keywords: ['分頁', '分頁符號', '分隔頁'] },
          { time: '07:49', text: '套用簡報範本', keywords: ['簡報', '範本', '投影片', '套用範本'] },
          { time: '09:24', text: '魔法橡皮擦', keywords: ['魔法橡皮擦', '橡皮擦', '移除物件'] },
          { time: '11:38', text: '擴展背景 & 魔法抓取', keywords: ['擴展背景', '魔法抓取', '延伸背景', '抓取'] },
          { time: '13:05', text: '插入影片至投影片', keywords: ['插入影片', '嵌入', '影片', '投影片'] },
          { time: '14:02', text: '圖表製作', keywords: ['圖表', '統計圖', '資料視覺化'] },
          { time: '15:12', text: '轉場與動畫設定', keywords: ['轉場', '動畫', '動態效果'] }
        ]
      },
      {
        title: 'Canva [影片編輯] 從零開始！',
        youtubeId: 'PAQtLHmYeYg',
        chapters: [
          { time: '00:00', text: '基礎影片剪輯技巧', keywords: ['影片剪輯', '剪輯', '裁切', '時間軸', '片段'] },
          { time: '02:29', text: '片頭動畫製作', keywords: ['片頭', '片頭動畫', '動畫'] },
          { time: '05:01', text: '製作旁白', keywords: ['旁白', '錄音', '配音'] },
          { time: '06:39', text: '地圖動畫製作', keywords: ['地圖', '地圖動畫', '路線'] },
          { time: '08:13', text: '字卡製作 (Lower Third)', keywords: ['字卡', 'lowerthird', '下三分之一', '字幕條'] },
          { time: '09:42', text: 'Mockup 影片製作', keywords: ['mockup', '樣機', '影片模型'] },
          { time: '11:27', text: '配樂設定', keywords: ['配樂', '音樂', '背景音樂', '音量'] },
          { time: '12:13', text: '字幕設定', keywords: ['字幕', '字幕設定', '自動字幕'] }
        ]
      },
      {
        title: 'Canva [網站製作] 從零開始！',
        youtubeId: 'xiBXGVveMRY',
        chapters: [
          { time: '00:00', text: '網頁範本套用', keywords: ['網頁範本', '網站範本', '範本'] },
          { time: '01:50', text: '超連結設定', keywords: ['超連結', '連結', '網址'] },
          { time: '02:36', text: '新增網頁區塊 & 版面設計', keywords: ['網頁區塊', '區塊', '版面', '網頁排版'] },
          { time: '08:18', text: '建立滑動式相簿', keywords: ['滑動式相簿', '相簿', '輪播'] },
          { time: '11:17', text: '表單與頁尾製作', keywords: ['表單', '頁尾', '聯絡表單'] },
          { time: '13:25', text: '導覽列製作', keywords: ['導覽列', '導航', '導覽'] },
          { time: '14:19', text: '網頁發布', keywords: ['網站發布', '網頁發布', '發布', '上線'] },
          { time: '15:31', text: '自訂網域設定', keywords: ['自訂網域', '網域', 'dns', '網域設定'] }
        ]
      }
    ]
  },
  {
    id: 'charts', category: '資料處理', title: 'Excel 基礎教學',
    description: '從輸入資料與設定格式開始，練習製作表格、列印、加總、排序與篩選。',
    episodes: [
      {
        title: 'Microsoft Excel 基礎教學 | 從零開始打好基礎，進入職場必修的一門課！',
        youtubeId: 'PFRwOomIhoo',
        chapters: [
          { time: '00:00', text: 'Excel 簡介', keywords: ['excel', '簡介', '版本', 'microsoft365', '工作表'] },
          { time: '02:12', text: '資料輸入與格式設定', keywords: ['輸入', '格式', '儲存格', '對齊', '數字'] },
          { time: '06:42', text: '表格美化與列印設定', keywords: ['表格', '美化', '邊框', '底色', '列印'] },
          { time: '11:21', text: '資料加總、排序與篩選', keywords: ['加總', 'sum', '排序', '篩選', '總和'] }
        ]
      },
      {
        title: 'Microsoft Excel 基礎教學 (EP.2) 工作表管理 / 下拉選單 / 資料驗證 / 公式建立 / 相對與絕對參照',
        youtubeId: 'qS6__SvYFjM',
        chapters: [
          { time: '00:00', text: '工作表新增與管理', keywords: ['工作表', '新增工作表', '複製', '移動', '重新命名'] },
          { time: '01:44', text: '建立下拉選單', keywords: ['下拉', '選單', '清單', '選項'] },
          { time: '03:28', text: '資料驗證與限制', keywords: ['資料驗證', '驗證', '限制', '整數', '錯誤訊息'] },
          { time: '04:50', text: '在儲存格內嵌入圖片', keywords: ['圖片', '嵌入', '插入圖片', '儲存格'] },
          { time: '05:29', text: '介面快捷鍵', keywords: ['快捷鍵', '快速鍵', '功能區', 'alt'] },
          { time: '06:43', text: '產生數列', keywords: ['數列', '序號', '填滿', '等差'] },
          { time: '07:45', text: '建立公式', keywords: ['公式', '相對', '參照', '計算', '乘法'] },
          { time: '08:56', text: '絕對參照', keywords: ['絕對', '參照', '鎖定', '美元符號', 'f4', '固定'] }
        ]
      },
      {
        title: 'Microsoft Excel 基礎教學 (EP.3) 邏輯函數 IF / AND / OR / NOT / IFS / SWITCH',
        youtubeId: 'MtjE8gdDJMk',
        chapters: [
          { time: '00:00', text: '邏輯判斷公式', keywords: ['邏輯', '判斷', '條件', '比較', '折扣'] },
          { time: '01:32', text: '什麼是函數', keywords: ['函數', '引數', '參數', '參數分隔', 'function'] },
          { time: '02:39', text: 'IF 函數', keywords: ['if', '條件式', '成立', '真假', 'true', 'false'] },
          { time: '03:59', text: 'AND / OR / NOT 函數', keywords: ['and', 'or', 'not', '且', '或者', '否定'] },
          { time: '06:54', text: '巢狀 IF 公式', keywords: ['巢狀', '巢狀if', '雙重條件', '多層if', '多條件'] },
          { time: '07:43', text: 'IFS 函數', keywords: ['ifs', '多條件', '依序判斷'] },
          { time: '08:48', text: 'SWITCH 函數', keywords: ['switch', '相符', '匹配', '對照'] }
        ]
      },
      {
        title: 'Microsoft Excel 基礎教學 (EP.4) 條件式統計函數 COUNTIF(S) / SUMIF(S) / AVERAGEIF(S) / DATEDIF',
        youtubeId: 'RUUhtpmvmpU',
        chapters: [
          { time: '00:00', text: 'COUNTIF 函數', keywords: ['countif', '計數', '單一條件', '數量'] },
          { time: '01:55', text: '使用萬用字元設定篩選條件', keywords: ['萬用字元', '萬用', '星號', '問號', '波浪號', '文字條件'] },
          { time: '03:20', text: 'COUNTIFS 函數', keywords: ['countifs', '多條件', '多個條件', '多重條件', '條件範圍'] },
          { time: '04:43', text: 'SUMIF / AVERAGEIF 函數', keywords: ['sumif', 'averageif', '單條件加總', '單條件平均', '平均值'] },
          { time: '05:53', text: 'DATEDIF 函數', keywords: ['datedif', '日期', '年資', '年齡', '天數', '差距'] },
          { time: '07:01', text: 'SUMIFS / AVERAGEIFS 函數', keywords: ['sumifs', 'averageifs', '多條件加總', '多條件平均', '薪資'] }
        ]
      },
      {
        title: 'Microsoft Excel 基礎教學 (EP.5) 查詢參照函數 VLOOKUP / XLOOKUP / IFERROR / INDEX / MATCH',
        youtubeId: 'fVSylPMUMNY',
        chapters: [
          { time: '00:00', text: 'VLOOKUP 函數', keywords: ['vlookup', '查詢參照', '垂直查詢', '精確比對', '查詢範圍'] },
          { time: '03:42', text: '表格物件 (Table)', keywords: ['表格物件', 'table', '結構化參照', '表格名稱'] },
          { time: '05:54', text: 'IFERROR 函數', keywords: ['iferror', '錯誤處理', '#n/a', '錯誤值'] },
          { time: '06:58', text: 'XLOOKUP 函數', keywords: ['xlookup', '查找陣列', '傳回陣列'] },
          { time: '08:10', text: 'INDEX / MATCH 函數', keywords: ['index', 'match', '位置', '索引', '比對'] },
          { time: '10:20', text: '簡易產品查詢表製作', keywords: ['產品查詢', '商品查詢', '產品圖片', '查詢表', '商品'] }
        ]
      }
    ]
  },
  {
    id: 'html', category: '網頁設計', title: 'HTML 網頁結構',
    description: '用標題、段落與連結，組成一頁自己的課程介紹。',
    episodes: [
      { title: '【html】1小時初學者教學', youtubeId: 'CLUPkcLQm64' }
    ]
  },
  {
    id: 'css', category: '網頁設計', title: 'CSS 版面與配色',
    description: '從撰寫 CSS 開始，練習設定顏色、內距與外距。',
    episodes: [
      { title: '【css】如何撰寫css', youtubeId: 'sDUWDtrvizI' },
      { title: '【css】color 顏色', youtubeId: 'OjPzTq-NJw0' },
      { title: '【css】padding & margin', youtubeId: 'xmsh58bBSbc' }
    ]
  },
  {
    id: 'javascript', category: '網頁設計',
    title: 'JavaScript 快速上手！',
    description: '從變數、條件式和函式學起，動手做出可新增、勾選和刪除任務的待辦事項。',
    episodes: [
      {
        title: 'JavaScript 快速上手！用一個實戰範例迅速掌握所有重點語法！',
        youtubeId: '0FLkwZ-PH2I',
        chapters: [
          { time: '00:00', text: 'VS Code 下載與基本設定', keywords: ['vscode', '下載', '編輯器', '設定'] },
          { time: '03:26', text: '變數與常數宣告', keywords: ['變數', '常數', '宣告', 'let', 'const'] },
          { time: '04:47', text: '資料類型：數字 (number)', keywords: ['資料類型', '資料型態', '型別', '數字', 'number'] },
          { time: '06:17', text: '資料類型：字串 (string)', keywords: ['資料類型', '資料型態', '型別', '字串', 'string'] },
          { time: '08:37', text: '資料類型：布林 (boolean)', keywords: ['資料類型', '資料型態', '型別', '布林', 'boolean', 'true', 'false'] },
          { time: '09:47', text: 'If 條件式', keywords: ['條件', '判斷', 'if', 'else'] },
          { time: '11:31', text: '資料類型：陣列 (array)', keywords: ['資料類型', '資料型態', '型別', '陣列', 'array'] },
          { time: '12:33', text: '迴圈 (Loop)', keywords: ['迴圈', '循環', 'for', 'loop'] },
          { time: '14:03', text: '函式 (Function)', keywords: ['函式', '函數', 'function', 'return'] },
          { time: '14:51', text: '待辦事項 App 製作', keywords: ['待辦', 'todo', '新增任務', '刪除任務', 'dom'] },
          { time: '22:26', text: '待辦事項 App CSS 美化', keywords: ['待辦', 'todo', 'css', '美化', '樣式', '排版'] }
        ]
      }
    ]
  },
  {
    id: 'python-drinks', category: '程式設計', title: '用變數計算飲料總價',
    hiddenFromCatalog: true,
    description: '把單價與杯數存進變數，寫出你的第一個結帳算式。',
    subtitle: 'Python 實作 · 單價、杯數與乘法',
    video: 'outputs/Python入門－用變數計算飲料總價.mp4',
    questions: [
      { text: '兩杯 50 元的飲料，要怎麼算出總價？', answer: '將單價 price 乘以杯數 cups，再用 print(price * cups) 顯示結果。兩杯的總價是 100 元。', time: '00:34',
        keywords: ['總價', '兩杯', '單價', '乘法'] },
      { text: '改買三杯，要修改哪個變數？', answer: '把 cups 改成 3，單價 price 維持 50。再次執行後，總價就是 150 元。', time: '00:51',
        keywords: ['三杯', '3杯', '修改杯數', 'cups'] }
    ]
  }
];
