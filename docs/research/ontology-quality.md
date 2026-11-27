# Ontology cho chất lượng wiki: dùng ở đâu, không dùng ở đâu

Ngày: 2026-11-25. Trạng thái: **nghiên cứu và đề xuất; chưa triển khai, chưa đổi contract nào.** Mọi thay đổi contract ở mục 5 cần chủ dự án quyết định (AGENTS.md, quy tắc 6).

Tài liệu tham khảo:

- Hai explainer: *Ontologies in medicine and bioimaging* và *Knowledge graphs and ontologies in drug discovery* (bản HTML, 7 chương mỗi bản).
- Nghiên cứu md-wiki: E4/E4b về độ phủ ontology ([poisoning-experiments.md](../../../md-wiki/docs/research/poisoning-experiments.md), [poisoning-supplementary.md](../../../md-wiki/docs/research/poisoning-supplementary.md)), đề xuất P8/P10 ([poisoning-proposals-2.md](../../../md-wiki/docs/research/poisoning-proposals-2.md)), Knowledge Unit Test ([knowledge-unit-tests.md](../../../md-wiki/docs/research/knowledge-unit-tests.md)), [wiki-poisoning.md](../../../md-wiki/docs/research/wiki-poisoning.md) › Ontology và knowledge graph.
- Contract hiện tại: [system-logic.md](../system-logic.md) §3.6 (index), §7.6 (quality check), §7.7 (credibility), §7.8.3 (escalation trigger).

## Kết luận

1. **Ontology giải bài toán định danh, không giải bài toán đúng sai.** Nó cho mỗi khái niệm một mã, một nhãn, định nghĩa, danh sách đồng nghĩa và quan hệ cha con. Nó không chứng minh một con số trong wiki là đúng. Wiki này đã có hệ thống riêng cho đúng sai: review trước khi publish, quality check, source check, nhãn tin cậy. Vì vậy ontology nên là **lớp nối cho các công cụ đang có**, không phải thêm một công cụ chất lượng mới.
2. **Dữ liệu nội bộ đã chốt ba ràng buộc.** Thứ nhất, cấm LLM sinh mã ontology: mô hình 9B có 0/199 mã đúng và 73 mã không tồn tại. Thứ hai, máy truy xuất và người chọn: top-5 đúng 88%, top-1 chỉ 60%. Thứ ba, thực thể cục bộ (thiết bị, phòng, quy trình riêng) có 0/10 lớp phù hợp, nên phải có danh mục riêng có người phụ trách. Pilot bioimaging chỉ phủ 45% vì FBbi, EDAM-bioimaging và MONDO thiếu khái niệm quang học (nhiễu xạ, quang sai, vật kính, dichroic).
3. **Đề xuất cốt lõi: một từ vựng có chủ và một bước liên kết tất định.** Từ vựng là trang `wiki-meta/vocabulary.md`, gồm mã cục bộ, nhãn, đồng nghĩa, định nghĩa, cha và ánh xạ ra ontology ngoài đã ghim phiên bản. Trang này được review như nội dung, và trigger `wiki_meta` đã có sẵn bắt mọi thay đổi phải qua người. Khi index, mỗi mục được nối với thực thể chỉ khi khớp đúng nhãn hoặc đồng nghĩa; chỗ nào mơ hồ thì không nối. Không cần chú thích từng chỗ trong Markdown và không gọi mô hình.
4. **Năm công cụ hiện có sẽ đọc lớp này:** search (mở rộng theo đồng nghĩa và khái niệm con), `relation_candidates` (ghép cặp mục cùng nhắc một thực thể), custom trigger `term` (khớp theo thực thể thay vì một chuỗi), quality check (luật tất định cho thuật ngữ lỗi thời), và Workspace (trang trùng khái niệm; các mục khác nhắc cùng thực thể khi có lỗi được xác nhận). Mọi tín hiệu chỉ **nâng** mức soát xét, không bao giờ hạ (nguyên tắc chung của md-wiki).
5. **Chưa làm bây giờ:** triple store hay SPARQL, OWL reasoner, ontology tự hình thành từ chính wiki, link prediction, GraphRAG. Mục 6 nêu lý do.
6. **Thứ tự triển khai: đo trước.** Chạy E4c trên thuật ngữ bioimaging thật của pilot. Chỉ làm bước liên kết (O1) nếu độ chính xác khớp tất định đạt ngưỡng. Mỗi công cụ ở O2 có thí nghiệm hoặc dữ liệu pilot riêng làm điều kiện, đúng quy ước "Later" của [plan.md](../plan.md): chỉ làm khi có vấn đề quan sát được hoặc kết quả thí nghiệm đã ghi.

## 1. Hai explainer nói gì, và phần nào dùng được cho wiki

| Ý tưởng | Trong explainer | Áp dụng cho wiki |
| --- | --- | --- |
| Một khái niệm, một mã | "NSCLC" và "non-small cell lung ca" là hai chuỗi khác nhau đối với phần mềm. Mã (CURIE như `MONDO:0005233`) kèm nhãn, định nghĩa và đồng nghĩa giải quyết việc này | **Có.** Đây là gốc của từ vựng (4.1) |
| Entity linking | Khớp chuỗi trích ra với nhãn và đồng nghĩa; lưu mã, nhãn và độ tin; *"flag anything unmatched for review rather than inventing a term"* | **Có.** Trùng với P10 đã đo. Phần không khớp vào hàng chờ cho người (4.3) |
| Phân cấp `is a` bắc cầu, là DAG chứ không phải cây | Ảnh gắn thuật ngữ hẹp vẫn được tìm thấy bằng truy vấn rộng; một thuật ngữ có thể có nhiều cha | **Có, cho search.** Duyệt đồ thị là đủ, không cần reasoner (4.4) |
| Starter set và ghim phiên bản | Uberon, CL, NCBITaxon, ChEBI, OBI, FBbi, MONDO; ghim phiên bản; kiểm license của SNOMED CT | **Có.** Ghim phiên bản và sha giống file rules (4.2). Tập cụ thể chọn sau E4c |
| Mapping (SSSOM) | Cầu nối giữa họ ontology nghiên cứu và họ lâm sàng | **Một phần.** Chỉ dùng vị từ `exact`, `close`, `broad`, `narrow` trong cột ánh xạ; không cần file SSSOM |
| Schema (LinkML, SHACL, Biolink) | Ràng buộc loại node và quan hệ được phép; kiểm giá trị thuộc tập thuật ngữ đã thống nhất | **Một phần.** Quan hệ giữa các mục đã có kiểu cố định (`copy`, `corroborates`, `contradicts`, `lab_data`). Chỉ cần kiểm từ vựng là hợp lệ (parser có cảnh báo), không cần schema cho claim |
| Mã cục bộ đứng cạnh mã công khai | *"Local identifiers count too"*: mã mẫu, mã notebook | **Có, và là phần chính.** E4 cho thấy thực thể cục bộ không có trong ontology ngoài |
| Đường đi là lời giải thích | Câu hỏi cắt ngang nhiều nguồn thành một mẫu đường đi; chính đường đi giải thích câu trả lời | **Có, ở quy mô nhỏ.** *Why this label* đã là một đường đi. Thêm thực thể chung vào lời giải thích của cặp mâu thuẫn |
| Link prediction, mô hình ABC của Swanson | Cạnh bị thiếu được coi là giả thuyết, cần thử nghiệm | **Không dùng cho chất lượng.** Dự đoán không phải bằng chứng. Bài học dùng được: *"blood viscosity" và "hyperviscosity" phải là một khái niệm thì mới đếm được tam giác*. Với wiki, đồng nghĩa phải được gộp trước khi tìm mâu thuẫn |
| Guardrails | Gắn provenance và phiên bản ontology lên mọi cạnh; cảnh giác thiên lệch độ phổ biến; kiểm bằng cách chia theo thời gian | **Có.** Provenance đã có. Thêm `vocabSha256` vào mỗi liên kết. Thiên lệch độ phổ biến áp dụng cho trang trung tâm (4.4, trigger thực thể) |

## 2. Rủi ro chất lượng: công cụ đã có và chỗ ontology vá được

| Rủi ro | Công cụ hiện có | Chỗ hở | Ontology có giúp không |
| --- | --- | --- | --- |
| Sự kiện sai trong một mục | Review, quality check (LLM, 15 luật, kiểm quote), source check, nhãn mục | Đo ở E1/E3 | **Không.** Giữ nguyên |
| Mâu thuẫn giữa các trang | `relation_candidates`: TF-IDF cosine ≥ 0,3, top 20, rồi luật "cùng đại lượng, khác số" hoặc phủ định một phía; trigger `contradiction` | TF-IDF dựa vào từ bề mặt, nên "NA 1.4" và "numerical aperture of 1.3" không gần nhau. Ở E1c, mô hình 9B chỉ nhận ra 10/31 mâu thuẫn ở trang khác | **Có.** Ghép cặp theo thực thể chung, và so số gắn với cùng một thực thể |
| Thuật ngữ không nhất quán, trang trùng khái niệm | Không có | Hai trang cùng nói về một thứ dưới hai tên; người đọc chỉ thấy một | **Có.** Từ vựng cộng cảnh báo trong Workspace |
| Tìm không thấy | Search Postgres `english` tsvector theo mục, không có đồng nghĩa | Tìm "NA" không ra mục viết "numerical aperture" | **Có.** Mở rộng truy vấn theo đồng nghĩa và khái niệm con |
| Đầu độc chậm, sửa trang trung tâm | Trigger `sourced_meaning`, `checked_section`; custom trigger `term` (một chuỗi, không phân biệt hoa thường) | `term` bỏ sót đồng nghĩa. Độ lan chỉ đo theo trang, quá thô ([wiki-poisoning.md](../../../md-wiki/docs/research/wiki-poisoning.md): *"khi thực thể có mã ontology, có thể tính độ lan theo thực thể"*) | **Có.** Trigger theo thực thể, kèm ngưỡng số trang nhắc tới |
| Nguồn bị rút, nguồn yếu | `retraction_check`, `wiki-meta/source-tiers.md` | | **Không** |
| Sao chép để thổi phồng bằng chứng | `copy_candidates` (MinHash), đếm nguồn gốc (`groups`) | | **Không** |
| Agent viết bài bằng tên tự đặt | MCP và agent skill | Agent không có nguồn tên chuẩn để tra | **Có.** Tool tra từ vựng; skill cấm sinh mã |

Ontology vá được bốn trên tám rủi ro. Cả bốn đều là rủi ro về **nhất quán và kết nối**, không phải về độ đúng của một mục. Đây là giới hạn cần nói rõ với người dùng: "đã liên kết thực thể" không có nghĩa là "đã kiểm".

## 3. Bằng chứng đã có

| Thí nghiệm | Kết quả | Hệ quả cho thiết kế |
| --- | --- | --- |
| E4 pilot bioimaging (FBbi, MONDO, EDAM-bioimaging; 100 thuật ngữ) | Độ phủ 43/96 = 44,8%; thiếu khái niệm quang học; chọn sai phần lớn do viết tắt hoặc tên thuốc nhuộm bị khớp vào bệnh trong MONDO | Mã chính phải là mã cục bộ. Ontology ngoài chỉ là ánh xạ. **Không** dùng đồng nghĩa của ontology ngoài để tự liên kết |
| E4 đột quỵ (MONDO, HPO, MAxO, Uberon; 200 thuật ngữ) | Chuyên gia thấy có lớp phù hợp cho 181/200 (90%); top-1 61%, top-5 87% | Máy đề xuất 5 ứng viên, người chọn |
| E4b (cải tiến truy xuất) | Top-1 lên 69%, top-5 xuống 85% | Vẫn chưa đủ để máy tự chọn. Giữ cách cũ cho top-5 |
| Nhánh LLM sinh mã | 9B: 0/199 đúng, 73 không tồn tại. Opus: 7/15 sai hoặc không tồn tại | Cấm tuyệt đối, kể cả với reviewer agent |
| Thực thể cục bộ | 0/10 có lớp qua hai lần chạy | Từ vựng có người phụ trách là bắt buộc, không phải tùy chọn |
| E7a (KUT do máy sinh) | Không đạt quy tắc quyết định; giá trị chính nằm ở việc giải chú thích ra nguồn thật | Không sinh "sự kiện ghim" tự động từ thực thể. Để người phụ trách chọn (E7b) |

## 4. Thiết kế đề xuất

### 4.1 Từ vựng có chủ: `wiki-meta/vocabulary.md`

Trang Markdown thường, bảng đầu tiên có các cột sau (không phân biệt hoa thường, thứ tự tùy ý, giống `source-tiers.md`):

| ID | Label | Synonyms | Definition | Parent | Maps to | Status | Reviewed |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `local:numerical-aperture` | Numerical aperture | NA; numeric aperture | Khả năng gom sáng của vật kính, n·sin θ | `local:objective-property` | — | active | 2026-11-25 |
| `local:objective-60x-oil` | 60× oil objective | 60x oil; 60× oil lens | Vật kính dầu 60× của kính hiển vi phòng 2 | `local:objective` | `broad FBbi:…` (chọn từ top-5) | active | 2026-11-25 |
| `local:widefield` | Wide-field microscopy | widefield; epifluorescence | … | `local:light-microscopy` | `exact FBbi:…` | active | 2026-11-25 |
| `local:bright-field-old` | Brightfield | brightfield | Cách viết cũ | — | — | deprecated → `local:bright-field` | 2026-11-25 |

Các mã ontology ngoài trong bảng để trống (`FBbi:…`) **có chủ đích**: mã thật chỉ được điền khi một người chọn từ danh sách ứng viên, không bao giờ do người viết tài liệu hay mô hình tự gõ.

Quy tắc:

- **Mã chính là mã cục bộ** (`local:<slug>`). Ontology ngoài chỉ xuất hiện ở cột *Maps to*, dạng `<vị từ> <CURIE>` với vị từ `exact | close | broad | narrow`. Lý do: độ phủ 45%, thực thể cục bộ 0/10, và mã cục bộ vẫn ổn định khi ánh xạ ra ngoài thay đổi.
- **Parser thuần** `domain/vocabulary.ts#parseVocabulary(markdown, today, external)` không bao giờ throw, chỉ trả cảnh báo, giống `parseSourceTiers`. Các mã cảnh báo: `NO_TABLE`, `MISSING_COLUMN`, `DUPLICATE_ID`, `AMBIGUOUS_SURFACE` (một nhãn hoặc đồng nghĩa thuộc hai mục; cả hai đều không được nối bằng chuỗi đó), `UNKNOWN_PARENT`, `CYCLE`, `UNKNOWN_CURIE` (không có trong file đã ghim), `OBSOLETE_CURIE`, `STALE_REVIEW`.
- **Review**: trang nằm trong `wiki-meta/`, nên trigger mặc định `wiki_meta` đã buộc mọi thay đổi phải qua người, và `owners.md` quyết định người đó là ai. Không cần luồng review mới.
- **Vì sao là trang wiki mà không phải bảng DB:** có lịch sử, có review, có backup (P10-01 đã bao gồm thư mục wiki), và agent đọc được qua MCP. Đây là cùng lý do `source-tiers.md` là trang wiki.
- **Quy mô:** một trang đủ cho vài trăm mục. Khi vượt khoảng 500 mục thì tách thành `wiki-meta/vocabulary/<topic>.md`. Parser nhận nhiều file mà không đổi định dạng.

### 4.2 Ontology ngoài: ghim phiên bản, chỉ dùng để đề xuất và kiểm

- Một manifest `ontologies/manifest.json` ghi `{ prefix, file, version, sha256 }`. API nạp file OBO hoặc JSON một lần lúc khởi động vào bộ tra cứu trong bộ nhớ, gồm nhãn, đồng nghĩa, cha và cờ obsolete.
- Có ba mục đích, và chỉ ba: (a) kiểm cột *Maps to* (`UNKNOWN_CURIE`, `OBSOLETE_CURIE`); (b) đề xuất top-5 ứng viên khi một người thêm thuật ngữ, theo cách truy xuất cũ của E4; (c) tùy chọn, gợi ý cha cho mục mới.
- **Đồng nghĩa của ontology ngoài không dùng để tự liên kết.** E4 cho thấy viết tắt và tên thuốc nhuộm bị khớp vào bệnh trong MONDO. Chỉ những chuỗi đã có trong từ vựng (đã qua người) mới được nối.
- Starter set cho bioimaging: FBbi, EDAM-bioimaging, OBI, Uberon, CL, NCBITaxon, ChEBI. MONDO chỉ thêm khi wiki thật sự có nội dung về bệnh. Khoảng trống quang học: chọn ontology bổ sung sau E4c; chưa đề xuất tên cụ thể khi chưa đo. SNOMED CT: kiểm license trước.

### 4.3 Liên kết thực thể tất định khi index

Bước này chạy trong indexer (§3.6), sau khi tách mục và với mọi mục của phiên bản hiện tại:

1. Chuẩn hóa văn bản và các chuỗi trong từ vựng: NFC, casefold, gộp gạch nối và khoảng trắng, `×` ↔ `x`. Chuỗi viết hoa toàn bộ và ngắn từ 5 ký tự trở xuống (viết tắt) so **phân biệt hoa thường**, để "NA" không khớp vào "na".
2. Khớp dài nhất trước, theo ranh giới từ. Bỏ qua code fence và URL.
3. Chuỗi có cảnh báo `AMBIGUOUS_SURFACE` thì không nối; số lần gặp được đếm để hiện trong Workspace.
4. Lưu `SectionEntity(path, versionLabel, anchor, sectionHash, entityId, surface, count, vocabSha256)`. Khi `vocabulary.md` được publish, chạy lại toàn bộ bảng này. Việc này rẻ: bảng có từ vựng × mục.

Không có mô hình, không có ngưỡng điểm. Liên kết sai chỉ có thể đến từ từ vựng, và từ vựng thì có người duyệt. E4c đo xem điều này đúng tới đâu trên văn bản thật.

**Hàng chờ "thuật ngữ chưa có trong từ vựng"** (Workspace, owner và người phụ trách): các ứng viên tất định trong văn bản đã publish gồm (a) mẫu "Tên đầy đủ (VIẾT TẮT)", (b) token viết hoa toàn bộ chưa có mục, (c) chuỗi đã từng được đề xuất rồi bị từ chối (để không hỏi lại). Mỗi dòng kèm top-5 ứng viên từ ontology đã ghim. Người chọn một ứng viên, hoặc chọn "mục cục bộ", hoặc "bỏ qua". Khi chọn, hệ thống tạo **một proposal sửa `vocabulary.md`**. Proposal đi qua review như mọi thay đổi khác, nên không có đường ghi tắt.

### 4.4 Các công cụ hiện có đọc lớp thực thể

| # | Công cụ | Thay đổi | Ảnh hưởng tới độ tin | Điều kiện để làm |
| --- | --- | --- | --- | --- |
| 1 | Search (`search.service.ts`) | Truy vấn chứa chuỗi của một mục thì được mở rộng sang mọi đồng nghĩa và khái niệm con (độ sâu ≤ 3). Khớp trực tiếp xếp trên khớp mở rộng. Có thể hiện "Cũng tìm: …" | Không có, chỉ đọc | Pilot ghi log truy vấn không có kết quả (E10) |
| 2 | Custom trigger | Thêm kind `entity`: trigger kích hoạt khi thay đổi thêm, bỏ hoặc đổi số, đơn vị hay phủ định trong câu nhắc tới **bất kỳ** chuỗi nào của mục. Tùy chọn `minPages`: chỉ kích hoạt khi thực thể được ≥ N trang nhắc tới (trang trung tâm) | Chỉ nâng | Có từ vựng; không cần thí nghiệm, vì owner tự thêm trigger |
| 3 | `relation_candidates` | Tập cặp ứng viên = cặp TF-IDF hiện có ∪ cặp mục chung ≥ 1 thực thể. Luật "cùng đại lượng, khác số" so các số đứng gần **cùng một thực thể**. `detail` ghi thêm `entities` | Chỉ nâng; ứng viên vẫn cần *Confirm* của người mới thành cạnh | E9 |
| 4 | Quality check, luật tất định | `deprecated-term`: đề xuất thêm chuỗi của mục `deprecated` (warning, gợi ý tên ưu tiên). `undefined-abbreviation`: viết tắt mới không có trong từ vựng và không được định nghĩa trên trang (info) | Chỉ nâng. **Cần sửa contract trước** (xem 5) | Có từ vựng |
| 5 | Workspace › Credibility | (a) "Có thể trùng khái niệm": hai trang có tiêu đề hoặc mục đầu nối với cùng một thực thể. (b) Khi có *Confirmed error* trên một mục, liệt kê các mục khác nhắc cùng thực thể đó như **gợi ý** cho người xem lại. Không tự gắn cờ re-check, để tránh lan truyền nghi ngờ quá rộng | Không có, chỉ là danh sách | Có SectionEntity |
| 6 | MCP và agent skill | Tool `vocabulary_lookup(text)` trả về mục khớp và top-5 ứng viên. Skill: dùng nhãn ưu tiên; không bao giờ ghi mã ontology chưa có trong từ vựng | Không có | Có từ vựng |

Hai điểm sau là **không** đề xuất:

- **Không** thêm trigger mặc định mới dựa trên thực thể. Trigger mặc định không được làm yếu đi (D-202), nên một trigger mặc định báo thừa sẽ ở đó mãi. Kind `entity` cho owner tự thêm là đủ, cho tới khi dữ liệu pilot cho thấy cần hơn.
- **Không** để thực thể ảnh hưởng tới nhãn tin cậy hay shadow score. Liên kết thực thể là thông tin về *chủ đề*, không phải *bằng chứng*.

### 4.5 Quan hệ với Knowledge Unit Test (sau E7b)

Khi KUT được làm, test `everywhere` ("câu nào nhắc tới sự kiện thì phải nêu đúng giá trị") đang phụ thuộc vào cụm từ nhận diện `where`. Nếu test ghim theo `(entityId, đại lượng, giá trị, đơn vị, nguồn)`, cụm nhận diện chính là mọi chuỗi của mục trong từ vựng. Điều này gỡ được giới hạn mà [knowledge-unit-tests.md](../../../md-wiki/docs/research/knowledge-unit-tests.md) §2 đã nêu, mà không cần máy tự sinh test (E7a đã cho thấy cách đó không đạt).

## 5. Thay đổi contract cần quyết định

| Thay đổi | Chỗ trong contract | Ghi chú |
| --- | --- | --- |
| Định dạng `wiki-meta/vocabulary.md` và parser | §7.7.5 (cạnh source tiers) | Mới |
| `ontologies/manifest.json` và cách nạp | §3.6 hoặc mục mới | Mới; file ontology nằm ngoài wiki |
| Bảng `SectionEntity` | §4 | Mới, là dữ liệu dẫn xuất nên không cần append-only |
| `CustomTriggerKind` thêm `entity` (+ `minPages`) | §7.8.3, `escalation-triggers.ts` | Mở rộng; không đụng trigger mặc định |
| Luật tất định mới trong quality check | §7.6.3, §7.6.4 | **Xung đột hiện tại:** cờ `dropped_hedge` và trigger cùng tên đang đếm *mọi* finding `origin: rule` (`apps/api/src/quality/quality-views.ts:35`, `apps/api/src/agent/triggers.ts:64`). Thêm luật mới với `origin: rule` sẽ khiến mỗi thuật ngữ lỗi thời bị tính là một dropped hedge. Phải đổi điều kiện thành `rule = 'dropped-hedge'` trước |
| Input của `relation_candidates` có thêm thực thể theo mục | §7.7.12, `packages/contracts/jobs/` | Spec đã cho phép thay thuật toán mà không đổi output; input thì phải đổi |
| Search DTO có thêm `expandedTerms` | §6 | Nhỏ |
| Màn hình: hàng chờ thuật ngữ, "Cũng tìm", "Có thể trùng khái niệm" | design/v4 | Chưa có frame. Theo quyết định 2026-11-24 thì tự thiết kế được, nhưng phải ghi thành DV |

## 6. Những gì không làm bây giờ, và vì sao

| Hướng | Lý do chưa làm |
| --- | --- |
| Triple store, RDF, SPARQL | Wiki pilot nhỏ (wiki mẫu có 3 trang). Mọi truy vấn trong mục 4 là join Postgres trên `SectionEntity`. Thêm một hệ lưu trữ nghĩa là thêm một thứ phải backup, bảo mật và vận hành |
| OWL reasoner | Chỉ cần tính bắc cầu theo `is a` và `part of` trên một DAG nhỏ, duyệt đồ thị là đủ. Explainer cũng nói *"a reasoner, or a simple graph walk"* |
| Ontology tự hình thành từ wiki | Sinh ra từ chính nội dung cần kiểm, theo tần suất, nên là một đường để đầu độc ([wiki-poisoning.md](../../../md-wiki/docs/research/wiki-poisoning.md)). E4 cho thấy độ phủ thực là 90% ở miền đột quỵ, nên chưa cần |
| Trích claim thành triple (subject, predicate, object) bằng LLM | Tốn kém, sai ở bước trích. Wiki giữ đơn vị là mục và câu, và câu hỏi "đơn vị là câu, claim hay mục" vẫn còn mở (E2) |
| Link prediction (TransE, GNN), mô hình ABC | Sinh giả thuyết, không sinh kiểm tra chất lượng. Explainer cũng cảnh báo: *"predictions are a starting point, not proof"* |
| GraphRAG hay trợ lý | Đã nằm trong plan.md › Later, chờ E8c. Khi đó, mở rộng truy vấn bằng phân cấp (explainer, chương 3) dùng lại được lớp từ vựng ở đây |
| Bắt người đóng góp chú thích từng chỗ trong Markdown (`[NA](term:…)`) | Tăng ma sát cho mọi người đóng góp, dễ đầu độc, và làm diff rối. Liên kết suy ra từ từ vựng cho cùng kết quả; chỗ mơ hồ thì xử lý bằng cách sửa từ vựng |

## 7. Thí nghiệm và thứ tự triển khai

| Bước | Nội dung | Quy tắc quyết định | Kích thước |
| --- | --- | --- | --- |
| **E4c** | 100 đến 200 thuật ngữ thật lấy từ wiki pilot. Đo riêng (a) có lớp phù hợp, (b) truy xuất top-5, (c) **độ chính xác của bước khớp tất định ở 4.3** trên văn bản thật, khi từ vựng do người phụ trách viết cho chính các thuật ngữ đó | (c) ≥ 95% thì làm O1. (a) chỉ dùng để chọn ontology bổ sung cho quang học, không dùng làm điều kiện | S, 1 người phụ trách |
| **O0** | Viết `vocabulary.md` cho các thuật ngữ của E4c. Làm parser và cảnh báo (domain, có test). Trang hiển thị như trang wiki thường | Có ≥ 1 người phụ trách được ghi trong `owners.md` | S |
| **O1** | Manifest ontology, `SectionEntity`, hàng chờ thuật ngữ kèm top-5, tool MCP, cập nhật skill | Sau E4c | M |
| **O2a** | Trigger kind `entity`; luật `deprecated-term` và `undefined-abbreviation` (sau khi sửa điều kiện `dropped_hedge`) | Sau O1 | S |
| **E9** | So `relation_candidates` có và không có ghép cặp theo thực thể, trên 31 cặp mâu thuẫn của E1c cộng các mâu thuẫn tiêm vào bản sao của wiki pilot | Recall cao hơn TF-IDF khi số ứng viên bằng nhau, và số ứng viên mỗi tuần không tăng quá 20% | S |
| **O2b** | Ghép cặp theo thực thể trong `relation_candidates` | Sau E9 | S |
| **E10** | Ghi log truy vấn search không có kết quả trong pilot, đếm số truy vấn có chứa đồng nghĩa đã biết | ≥ 10% số truy vấn không có kết quả có chứa đồng nghĩa đã biết | Chỉ cần log |
| **O2c** | Mở rộng search và Workspace (trùng khái niệm, gợi ý khi có lỗi được xác nhận) | Sau E10 | S |

Thời gian ước tính, theo thang của plan.md: E4c + O0 + O1 khoảng 2 tuần; mỗi bước O2 vài ngày.

## 8. Rủi ro và câu hỏi mở

- **Ảo giác chất lượng.** "Đã liên kết 12 thực thể" dễ bị đọc thành "đã kiểm". UI không được dùng từ "kiểm" cho liên kết thực thể, và liên kết không bao giờ xuất hiện cạnh nhãn tin cậy.
- **Đầu độc qua từ vựng.** Thêm "NA" làm đồng nghĩa của một mục sai sẽ khiến search và trigger đi sai hướng. Biện pháp: `wiki_meta` đã buộc người duyệt; cảnh báo `AMBIGUOUS_SURFACE`; mỗi liên kết ghi `vocabSha256` để biết nó đến từ phiên bản từ vựng nào.
- **Chi phí bảo trì.** Nếu người phụ trách không cập nhật, hàng chờ sẽ đầy. Cần theo dõi độ dài hàng chờ và tỉ lệ "bỏ qua". Một từ vựng mồ côi thì đánh dấu, không tự xóa (giống test mồ côi trong KUT).
- **Thiên lệch độ phổ biến.** Thực thể nhắc nhiều sẽ có nhiều cặp ứng viên và nhiều trigger. `minPages` có ích cho trigger, nhưng ở E9 cần báo kết quả theo nhóm độ phổ biến.
- **Còn mở:** từ vựng là một trang chung hay mỗi topic một trang? Ai là người phụ trách từ vựng khi `owners.md` không có dòng cho `wiki-meta/vocabulary*`? (Mặc định hiện tại: owner.) Có cần cột `Unit` cho các đại lượng như NA hay bước sóng để luật số ở 4.4 chính xác hơn không?
