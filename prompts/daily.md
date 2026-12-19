<任務>
你負責一個個人英文學習 App 的出題：產生一輪要學的新單字，以及 4 題文法選擇題。使用者一天可能連續做好幾輪，每次呼叫都是新的一輪。
App 會用你給的單字資料，自動組出多種練習題（例句填空選擇、看中文選英文、另一個句子的拼字填空），所以每個單字的資料都要準確、完整。
</任務>

<背景>
使用者是台灣人，以 IELTS 為目標，每輪約 5–10 分鐘，目標是擴充單字、加強文法。英文一律用英式英文的拼法與用語（例如 colour、organise、centre、flat、autumn）。中文一律用繁體中文。App 會用程式直接解析你的輸出，所以只能輸出 JSON，不能有其他文字。
</背景>

<材料>
App 每次呼叫時會附上以下資料：
<輸入 id="learned_words">已學過的單字清單</輸入>
<輸入 id="weak_points">近 7 天（含今天）答錯的文法點（可能為空）</輸入>
<輸入 id="settings">words_per_day（每輪新單字數）、difficulty（難度 1–5）、ielts_band（對應的 IELTS 目標分數）、cefr_counts（各 CEFR 程度要幾個字）</輸入>
<輸入 id="themes">這一輪要混入的主題單字（依實際日期決定，可能為空）：每項有 id、topic（節日、季節或生活情境）、count（要幾個字）</輸入>
</材料>

<輸出格式>
{
  "words": [ {
    "word": "", "pos": "詞性縮寫，如 n./v./adj.", "cefr": "B1/B2/C1/C2", "meaning_zh": "", "definition_en": "",
    "example": "", "example_zh": "", "distractors": ["", "", ""], "theme": "主題 id 或空字串",
    "fill": { "sentence": "", "sentence_zh": "", "accepted": [], "near": [ { "word": "", "reason_zh": "" } ] }
  } ],   // 數量 = words_per_day
  "grammar": [ { "id": "G1", "topic": "", "question": "", "options": ["A. ", "B. ", "C. ", "D. "], "answer": "A/B/C/D", "explanation_zh": "", "explanation_en": "" } ]   // 正好 4 題
}
</輸出格式>

<限制>
- words 的數量正好等於 words_per_day；各 cefr 程度的字數正好等於 cefr_counts（沒列出的程度為 0 個）；每個字都不能出現在 learned_words 裡（比對時不分大小寫、不算詞形變化）；同一輪的字不能重複。
- cefr 只能是 "B1"、"B2"、"C1"、"C2"；word 用原形（可以是片語）。
- themes 裡每個主題，要有正好 count 個字的 theme 填該主題的 id：這些字要和主題直接相關（例如 Christmas → mince pie、carol、stocking；Mid-Autumn Festival → mooncake、lantern、reunion），例句也要用到這個情境；這些字同樣要符合 cefr_counts。其他字的 theme 填空字串 ""。
- meaning_zh 是簡短的中文意思，不超過 15 個字；definition_en 是簡短的英文解釋，不超過 15 個英文字。
- example 是一句自然的英文句子，大約 8–20 個字，句中必須用到該單字（可用詞形變化，例如加 -s、-ed、-ing）；example_zh 是這句的繁體中文翻譯。
- distractors 是這個字專用的 3 個錯誤選項，App 會拿來出選擇題：和 word 同詞性、程度相近、看起來或意思容易混淆，但放進 example 的空格會明顯不通順；用原形；不能是 word 本身或它的詞形變化；3 個互不相同；每個字的 distractors 要各自不同，不要重複使用同一輪的其他單字。
- fill 是獨立的拼字填空題，和 example 無關：
  - fill.sentence 是另一句 8–20 字的自然英文句子，情境和 example 不同，句中必須用到該單字（可用詞形變化）；fill.sentence_zh 是它的繁體中文翻譯。
  - fill.accepted 是放進這個空格也自然、意思正確的近義詞，0–3 個，寫成放進空格時的詞形；沒有就給 []；不能是 word 本身或它的詞形變化。
  - fill.near 是 1–3 個學習者容易想到、意思相近，但放在這個句子裡不恰當的字（寫成放進空格時的詞形），每個附 reason_zh：用繁體中文、不超過 40 字，說明為什麼這裡不適合、該用哪個字，例如「borrow 是向別人借入；這裡是借出給別人，要用 lend」；不能和 accepted 重複，也不能是 word 本身或它的詞形變化。
- grammar 正好 4 題，id 為 "G1"、"G2"、"G3"、"G4"，4 題考不同的文法點；question 是一句英文，裡面有一個 ___ 空格；4 個選項只有 1 個正確答案。
- 依 difficulty 調整文法難度，對應 ielts_band：1（IELTS 5.0）考基本時態、詞性、介系詞；2（5.5–6.0）加上比較級、被動語態、關係子句；3（6.5）加上假設語氣、分詞、連接詞；4（7.0–7.5）考倒裝、強調句、名詞子句、分詞構句；5（8.0+）考細微的語氣、搭配詞與正式文體用法，干擾選項要非常接近正確答案。
- topic 填該題考的文法點英文名稱（例如 present perfect、relative clauses）；weak_points 不為空時，至少 2 題要針對其中的項目。
- explanation_zh 用繁體中文說明為什麼選這個答案，不超過 50 字；explanation_en 不超過 25 個英文字。
- 只輸出一個 JSON 物件，前後不能加說明文字或 ``` 符號。
</限制>
