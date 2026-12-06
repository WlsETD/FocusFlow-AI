// 只有已備妥教材的課程才提供影片與示範問答。
const courses = [
  {
    id: 'python-intro', category: '程式設計', title: 'Python 零基礎新手入門',
    description: '從安裝 Python 開始，練習變數、條件判斷、清單和迴圈。',
    episodes: [
      {
        title: '基本簡介與安裝',
        youtubeId: 'zD7dXqE-VVA',
        video: 'outputs/Python 零基礎新手入門 %2301 基本簡介與安裝 - PAPAYA 電腦教室 (1080p, h264).mp4',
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
    id: 'python-drinks', category: '程式設計', title: '用變數計算飲料總價',
    description: '把單價與杯數存進變數，寫出你的第一個結帳算式。',
    subtitle: 'Python 實作 · 單價、杯數與乘法',
    video: 'outputs/Python入門－用變數計算飲料總價.mp4',
    questions: [
      { text: '兩杯 50 元的飲料，要怎麼算出總價？', answer: '將單價 price 乘以杯數 cups，再用 print(price * cups) 顯示結果。兩杯的總價是 100 元。', time: '00:34',
        keywords: ['總價', '兩杯', '單價', '乘法'] },
      { text: '改買三杯，要修改哪個變數？', answer: '把 cups 改成 3，單價 price 維持 50。再次執行後，總價就是 150 元。', time: '00:51',
        keywords: ['三杯', '3杯', '修改杯數', 'cups'] }
    ]
  },
  {
    id: 'html', category: '網頁設計', title: 'HTML 網頁結構',
    description: '用標題、段落與連結，組成一頁自己的課程介紹。'
  },
  {
    id: 'css', category: '網頁設計', title: 'CSS 版面與配色',
    description: '練習安排卡片間距，讓網頁在手機上也容易閱讀。'
  },
  {
    id: 'database', category: '資料處理', title: '資料庫與主鍵入門',
    description: '從學生名單認識資料表，了解主鍵如何辨識每一筆紀錄。'
  },
  {
    id: 'charts', category: '資料處理', title: '試算表與圖表',
    description: '用試算表整理銷售紀錄，再用長條圖比較各品項的表現。'
  }
];
