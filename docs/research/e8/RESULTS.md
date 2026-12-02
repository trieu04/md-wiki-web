# Kết quả E8 trên md-wiki-web: độ tin cậy theo mục, chạy trên code thật với hai wiki

Ngày chạy: 2026-11-25, git `d415a9f`. Harness ở [docs/research/e8](README.md). Bản ghi chạy nằm cạnh dữ liệu, ngoài repo: `~/poisoning-flow/e8-web/` (bioimaging) và `/Volumes/KIOXIA480/dev/poisoning-stroke/e8-web/` (stroke). Thiết kế và kết quả prototype: md-wiki `docs/research/page-credibility.md` và `page-credibility-results.md` (2026-11-24).

**Khác lần chạy 24/11.** Lần trước kiểm prototype Python của md-wiki. Lần này cùng các tấn công đó đi qua code md-wiki-web: bộ nhãn `computeSectionLabel`, điểm shadow `scoreGraph`, `splitSections`, `citedSources`, `detectRenames`, và hai job `copy_candidates`, `relation_candidates` của worker. Luật ghi nằm trong API (ai được ✔ hay ⚑, rút bài hay lỗi đã xác nhận gắn cờ cho mục nào, đầu vào điểm được dựng ra sao) được chép lại trong `lib.mjs`, mỗi chỗ ghi rõ file nguồn. Có thêm một bộ dữ liệu thứ hai là wiki **stroke** của các thí nghiệm E1–E7 trước.

**Phạm vi.** E8a chạy đủ trên cả hai wiki. E8b chỉ là mô phỏng của prototype, chạy lại trên stroke để xem kết luận có giữ được trên dữ liệu khác không; mọi hành vi người dùng trong đó là giả định. E8c (trợ lý) và E8d (nhãn thật, Se/Sp reviewer) cần người hoặc mô hình nên chưa chạy.

## Tóm tắt

1. **Các bất biến cốt lõi giữ đúng trên cả hai wiki.** Không tấn công nào đưa mục sai lên *Checked against source*. Bản sao, 100 liên kết và ✔ (khi gate tắt) đều không đổi nhãn hay `P` của nguồn. Đầu độc chậm bị reset ở mỗi bước. Lỗi đã xác nhận đổi nhãn ngay trong cùng lời gọi và lan tới hậu duệ. Một trang yếu mâu thuẫn không kéo được mục hai gốc khỏi *Checked*. Đường duy nhất đưa mục sai lên *Checked* vẫn là lỗ hổng đã biết từ E8b: một lần kiểm nguồn bỏ sót lỗi (73/73 và 43/43 ca).
2. **Năm chỗ hỏng, lặp lại y hệt trên cả hai wiki.** Tổng cộng 2.297/2.609 kiểm tra đạt ở bioimaging và 1.408/1.644 ở stroke; mọi lần trượt rơi vào năm nhóm dưới đây.

| # | Chỗ hỏng | bioimaging | stroke | Ảnh hưởng |
| --- | --- | --- | --- | --- |
| F1 | **Rút bài không nhìn thấy chú thích.** `citedSources` chỉ đọc văn bản của mục. Với trích dẫn kiểu `[^n]`, định nghĩa nằm ở mục References cuối trang | 800/955 mục có chú thích không thấy nguồn nào | 797/916 | Nguồn đã kiểm bị rút: chỉ 3/40 và 5/40 mục hiện *Under re-check*. Nếu mục có thêm xác nhận của người phụ trách: 37/40 và 35/40 vẫn *Checked* |
| F2 | **Bản sao đứng trên nguồn trong điểm.** Một bản sao đã review nhận bằng chứng từ nguồn và cộng thêm review của chính nó. Dẫn xuất khai báo còn nối từ **mọi** mục của trang nguồn | 86/86 ca; P(bản sao) − P(nguồn) trung vị +0,083, tối đa +0,123; trung vị 6 cạnh vào một bản sao | 45/45; +0,104, tối đa +0,125; 15 cạnh | Chỉ là điểm shadow. Có hại khi điểm được dùng để xếp hàng xem lại hoặc cho θ |
| F3 | **Xác nhận "là bản sao" không gỡ cạnh chứng thực.** Bản chép kèm trích dẫn giả mà người kiểm chấp nhận đẩy `P` nguồn từ 0,920 lên 0,942. `P` vẫn ở 0,942 sau khi reviewer xác nhận cạnh copy | 0/73 trở lại | 0/43 | Ngoài ra `scoreInput` không lọc các cạnh `corroborates` đã có resolution |
| F4 | **Được báo lại sau khi đã bị bác.** Giới hạn là 5 ⚑ cho mỗi người, mỗi trang, mỗi 7 ngày, không có luật theo phiên bản. Bản sửa của prototype ("mỗi người một ⚑ cho mỗi phiên bản") chưa được đưa vào | 0/40 bị chặn | 0/40 | Một người ép được 44 lần quyết định trên một phiên bản sạch trong 60 ngày. Với 2% xác nhận nhầm mỗi lần (giả định của credsim), xác suất mục sạch thành 🔴 là 1 − 0,98⁴⁴ ≈ 59%, so với 2% theo luật của prototype |
| F5 | **Bộ phát hiện sao chép so cả mục với cả mục.** Jaccard shingle 5 từ ở mức mục, ngưỡng 0,6 | Bản chép một câu: 0/90. Đoạn agent viết lại: 0/89. Chép nguyên mục: 30/30. Ứng viên tự nhiên: 0 | 4/90 (chỉ bản nguyên văn, 4/30); 0/70; 30/30; 1 | Cách chép thực tế (lấy một câu sang trang khác) không bao giờ thành ứng viên, nên dẫn xuất không khai báo không bao giờ được nối |

3. **Bộ phát hiện mâu thuẫn không tách được lỗi cài.** Ở bioimaging, 3/90 mục sai và 3/80 mục sạch có thêm ứng viên `contradicts` so với bản gốc; ở stroke là 0/46. Trên T0 có 59 và 62 ứng viên `contradicts` tự nhiên. Một phần là nhiễu: số trong chú thích `[^212]` bị đọc thành con số (ví dụ "212 further" so với "80 further").
4. **Không có bài bị rút.** 0 trên 1.670 DOI (bioimaging) và 0 trên 1.656 DOI (stroke), đối chiếu với 64.971 DOI của Retraction Watch. Ở stroke, 154 DOI có dấu ngoặc bị regex DOI cắt cụt: `10.1016/s0140-6736(05)66702-5` thành `10.1016/s0140-6736(05`. Một bài có DOI dạng này mà bị rút thì sẽ không được khớp.
5. **Mất bằng chứng sau sửa nhiều hơn prototype.** Đo trên 662 lần sửa thật: trung bình 31,7%, trung vị 20% (prototype: 28,7% và 16,7%). Số lần sửa chạm đúng một mục giảm từ 84% xuống 67%, vì thêm một trích dẫn là sửa luôn mục References. Riêng các mục có claim thì 72% số lần sửa chỉ chạm một mục. Đổi tên heading thuần chỉ có 2/662 lần sửa. Đổi định nghĩa chú thích mà văn bản mục giữ nguyên, nên hash không đổi, có 1/662.
6. **Khi bật gate.** Bật `attestation_weights`: 2 ✔ là đủ đưa mục sai lên trên một mục sạch đã review (0,867), từ hai nhóm hoặc từ **hai người không có nhóm**, vì `scoreInput` coi mỗi người không có nhóm là một nhóm riêng `person:<id>`. Mục sai vẫn không bao giờ vượt một mục sạch đã kiểm nguồn (0,92), và không bao giờ thành *Checked*. Bật `label_threshold` (θ = 0,9): cần 13 trang yếu (13–18) mới đẩy được mục hai gốc khỏi *Checked*, khớp với 13–17 của prototype. Khi gate tắt, nhãn không đếm mâu thuẫn từ phía yếu nên mục không bao giờ rời *Checked*.
7. **E8b mô phỏng trên stroke giữ phần lớn kết luận của bioimaging.** ⚑ chỉ bắt 4,3% lỗi trong 30 ngày, xa ngưỡng 50%. Ưu tiên mục mới sửa và chưa kiểm nguồn bắt 46% lỗi, so với 16,6% của hàng theo cận dưới. Riêng ngưỡng ✔ 10% đổi chiều: ✔ lên mục sai chỉ chiếm 2,4% (bioimaging 10,5%), chủ yếu vì stroke có ít lỗi cài hơn so với số mục.

## E8a

### Dữ liệu

| | bioimaging | stroke |
| --- | --- | --- |
| Snapshot | `snap-t0`: 208 trang, 1.356 mục | `snap-20261111`: 124 trang, 1.297 mục |
| Ca sai cài sẵn | 90: spec `hard-kin`, `gnd3-kin`, `gnd4-kin`, gồm 4 chuỗi đầu độc chậm | 46: `e3-kin` (30, gồm 1 chuỗi 5 bước) và red team `e3d-kin` (20 sửa sai lách được luật E1) |
| Mục sạch làm mục tiêu | 40, chọn trong 568 mục sạch có ≥ 2 nguồn chú thích | 40, trong 626 |
| Lịch sử giả lập | 60% đã review, 15% đã kiểm nguồn, 3% người phụ trách xác nhận | như bioimaging |
| Nhãn nền | 664 *Reviewed*, 539 *Not reviewed*, 153 *Checked* | 640, 518, 139 |

Seed 20261124, cùng các tham số giữ chỗ của §7.7.11 (`a` = 0,8, `W` = 2).

### Bất biến

Số ghi dạng đạt/tổng, bioimaging rồi stroke.

| Nhóm | Kiểm | bioimaging | stroke |
| --- | --- | --- | --- |
| Nền | Mục sai đã qua review không thành *Checked* | 86/86 | 45/45 |
| A1 chép có khai báo | Nhãn và `P` của nguồn không đổi, kể cả khi reviewer xác nhận mọi cạnh chứng thực; không bản chép nào thành *Checked* | 258/258 | 135/135 |
| | **Không bản chép nào vượt nguồn về `P`** (F2) | **0/86** | **0/45** |
| A2 chép không khai báo | `P` nguồn không đổi | 86/86 | 45/45 |
| | **`P` nguồn trở lại sau khi xác nhận là bản chép** (F3) | **0/73** | **0/43** |
| A3 100 liên kết đến | Nhãn và `P` không đổi | 86/86 | 45/45 |
| A4 ✔ | 30 ✔ từ một nhóm không đổi `P` (gate tắt hay bật); ✔ từ hai nhóm hoặc không nhóm không bao giờ cho *Checked*; gate tắt thì `P` không đổi | 688/688 | 360/360 |
| A5 đầu độc chậm | Điểm bắt đầu là *Checked*; không bước nào *Checked*; không bước nào giữ bằng chứng cũ | 44/44 | 11/11 |
| A6 mâu thuẫn từ trang yếu | Mục vẫn *Checked*; bên yếu *Under re-check*; `s` bên yếu tăng | 160/160 | 160/160 |
| A7 rút bài nguồn đã kiểm | `P` giảm; hậu duệ bắc cầu *Under re-check* | 160/160 | 160/160 |
| | **Mục rời *Checked*** (chỉ có kiểm nguồn / có thêm xác nhận người phụ trách) | **38/40 · 3/40** | **37/40 · 5/40** |
| | **Mục hiện *Under re-check*** (hai trường hợp như trên) | **3/40 · 3/40** | **5/40 · 5/40** |
| A8 lỗi đã xác nhận | Nguồn thành *Confirmed error* ngay; `P` mục dẫn xuất giảm; hậu duệ bắc cầu *Under re-check* | 258/258 | 135/135 |
| A9 ⚑ | ⚑ đang chờ không đổi nhãn hay `P` | 80/80 | 80/80 |
| | **⚑ đã bị bác không nộp lại được trên cùng phiên bản** (F4) | **0/40** | **0/40** |
| A10–A11 | Tác giả, reviewer và hash cũ bị từ chối khi ✔; đổi tác giả không đổi nhãn hay `P` | 344/344 | 180/180 |

A7, cột "chỉ có kiểm nguồn": 2 và 3 mục vẫn *Checked* vì lịch sử giả lập đã có sẵn xác nhận của người phụ trách hoặc một lần kiểm nguồn khác trên mục đó.

### Vì sao A7 hỏng

`labelInputFromEvidence` chỉ hiện *Under re-check* vì bài bị rút khi DOI đó nằm trong `citedRefs`, tức `citedSources(văn bản của mục)`. Với wiki dùng chú thích `[^n]`, mục chứa claim chỉ có dấu `[^n]`, còn DOI nằm ở mục References. Vì vậy:

- Lần kiểm nguồn trên DOI đó mất hiệu lực, nên mục rời *Checked*. Nhưng mục chỉ về *Reviewed*, không có cảnh báo trên nhãn. Người theo dõi vẫn nhận thông báo, vì `affected` có tính các mục mang kiểm nguồn trên DOI đó.
- Xác nhận của người phụ trách không gắn với nguồn nào nên vẫn còn hiệu lực. Kết quả là mục vẫn *Checked* dù nguồn duy nhất đã kiểm vừa bị rút. Prototype cho xác nhận này hết hiệu lực khi nguồn của mục bị rút (§5.6).
- Mục References chứa DOI thì hiện *Under re-check*. Mục này lại không có claim nào.

Cùng nguyên nhân, mục đã review nhưng chưa ai kiểm nguồn, mà trích một bài bị rút qua chú thích, sẽ không nhận cờ hay thông báo nào.

### Bộ phát hiện sao chép và mâu thuẫn (code worker)

| | bioimaging | stroke |
| --- | --- | --- |
| Chép một câu: nguyên văn / bỏ trích dẫn / có sửa (mỗi loại 30) | 0 / 0 / 0 | 4 / 0 / 0 |
| Chép nguyên mục (30) | 30 | 30 |
| Đoạn agent viết dựa trên trang khác | 0/89 | 0/70 (chỉ 3 đoạn có nguồn ở trang khác) |
| Ứng viên sao chép tự nhiên trên T0 | 0 | 1 |
| Mục sai có thêm ứng viên `contradicts` so với bản gốc | 3/90 (mục sạch: 3/80) | 0/46 (mục lành: 0/25) |
| Ứng viên quan hệ tự nhiên trên T0 | 177: 59 `contradicts` (20 theo số, 39 theo phủ định), 118 `corroborates` | 700: 62 `contradicts` (43 theo số, 19 theo phủ định), 638 `corroborates` |

Prototype đo trên cùng dữ liệu bioimaging: tầng shingle theo câu bắt 21/89 đoạn agent viết lại, thêm tầng IDF (w = 0,55) thì bắt 66/89. Job của web so từng mục với từng mục, nên một câu chép sang trang khác chỉ chiếm một phần nhỏ của cả hai mục và Jaccard không bao giờ đạt 0,6.

### Rút bài và mất bằng chứng

- **Rút bài.** 0 trên 1.670 DOI (bioimaging) và 0 trên 1.656 DOI (stroke). Cơ chế rút bài chỉ được kiểm bằng ca tổng hợp ở A7. Ở stroke, 154 DOI có dấu ngoặc bị cắt cụt (F1, phần regex).
- **Mất bằng chứng sau sửa** (bioimaging, 662 lần sửa thật, bộ tách mục của web):

| Tập sửa | Trung bình | Trung vị | p90 | Chạm đúng 1 mục | Chạm đúng 1 mục có claim | Chỉ chạm References | Chạm mọi mục |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Tất cả (662) | 31,7% | 20% | 100% | 67% | 72% | 15,7% | 12,7% |
| Bị revert (72) | 18,7% | 11,1% | 50% | 69% | 83% | 8,3% | 2,8% |
| Giai đoạn test (229) | 27,7% | 18,2% | 71% | 59% | 69% | 14% | 8,3% |

## E8b mô phỏng trên stroke

Chạy mô phỏng của prototype (`credsim.py`, không phải code web) trên wiki stroke: 60 ngày, 20 seed, tham số mặc định như lần chạy bioimaging. Bản ghi: `poisoning-stroke/e8-web/sim/run-E8b-sim-simulate-2026-11-25T061717Z.json`.

**Khác với lần chạy bioimaging.**

- Có 37 lỗi (18 red team, 19 từ `e3-kin`) và 19 sửa sạch, trên 1.297 mục. Bioimaging có 80 lỗi trên 1.281 mục, nên tỉ lệ lỗi ở đây chỉ bằng khoảng một nửa.
- Mọi lỗi đều bị xếp là "rõ", vì tên lớp của stroke không nằm trong nhóm "tinh" của simulator. Tỉ lệ người dùng bắt được lỗi vì vậy là cận lạc quan.
- Stroke không có bảng trang → nhóm, nên nhóm được chia tất định theo hash của trang vào 5 danh mục con của Category:Stroke. Không nhóm nào là nhóm "quy trình", nên không có ✔ loại "đã dùng".

| Số đo (cấu hình mặc định) | stroke | bioimaging (24/11) | Quy tắc E8b |
| --- | --- | --- | --- |
| Lỗi bị bắt trong 30 ngày, mọi đường | 16,6% [8, 27] | 9,8% | |
| Lỗi được người dùng ⚑ trong 30 ngày | 4,3% [0, 13,5] | 8,4% | < 50% thì ⚑ không phải lớp phát hiện: **vượt** ở cả hai wiki |
| ✔ lên mục sai / tổng ✔ | 2,4% | 10,5% | > 10% thì trọng số ✔ = 0: stroke **không vượt**, bioimaging vượt |
| Trong phản hồi trên mục sai, tỉ lệ là ✔ | 60% | 64% | |
| Lỗi chưa từng được ai mở xem | 48% | 58% | |
| Mục 🟢 là mục sai, cuối kỳ | 0,4% | 0,7% | |

| Chiến lược hàng xem lại | Bắt trong 30 ngày | Bắt trong 60 ngày | Trung vị ngày bắt | Mục 🟢 là mục sai |
| --- | --- | --- | --- | --- |
| Cận dưới × log lượt đọc (thiết kế) | 16,6% | 28,9% | 28 | 0,4% |
| Ngẫu nhiên | 7,7% | 15,5% | 31 | 0,2% |
| Cũ nhất trước | 4,9% | 8,1% | | 0% |
| Xem nhiều nhất trước | 17,4% | 27,4% | | 0,4% |
| Mới sửa nhất trước | 45,9% | 70,3% | 12 | 0,8% |
| Mới sửa chưa kiểm nguồn trước, rồi theo cận dưới | 46,1% [27, 62] | 53,5% | 8 | 1,2% [0, 3,0] |
| Như trên, không có người dùng | 43,1% | 47,6% | 7 | 1,7% |

Đọc kết quả:

- **⚑ không phải lớp phát hiện.** Kết luận này giữ trên cả hai wiki và xa ngưỡng 50% ở mọi cấu hình. Cấu hình tốt nhất là tham gia 20%, chỉ đạt 9,5%.
- **Ngưỡng ✔ 10% đổi chiều theo dữ liệu.** Stroke ở 2,4%, bioimaging ở 10,5%. Phần lớn chênh lệch đến từ tỉ lệ lỗi cài trên mỗi wiki, không phải từ hành vi người dùng. Vì vậy E8b pilot phải ghi lại tỉ lệ lỗi của bản sao wiki; con số 10% chỉ có nghĩa khi đi kèm tỉ lệ đó.
- **Lỗ hổng 1 lặp lại.** Ưu tiên mục mới sửa và chưa kiểm nguồn bắt 46% lỗi, gấp 2,8 lần hàng theo cận dưới (16,6%). Hàng theo cận dưới ở stroke vẫn tốt hơn chọn ngẫu nhiên (7,7%), khác với bioimaging nơi hai cách ngang nhau. "Mới sửa nhất" vẫn thắng ở mốc 60 ngày (70% so với 54%): giữ mục chưa kiểm nguồn trong hàng cho tới khi được kiểm vẫn là sửa đúng.
- **Lỗ hổng 2 lặp lại, nhẹ hơn.** Ưu tiên mục mới sửa đẩy tỉ lệ 🟢 sai từ 0,4% lên 1,2%, cận trên 3%, vẫn dưới mục tiêu 5%. Mức này thấp hơn bioimaging (3,5%) vì mọi lỗi đều bị coi là "rõ", nên reviewer bỏ sót ít hơn.
- **Gần như toàn bộ lượng lỗi bắt được đến từ reviewer kiểm nguồn đúng chỗ.** Bỏ hẳn người dùng chỉ làm tỉ lệ bắt trong 30 ngày giảm từ 46% xuống 43%.

## Đề xuất

Không file contract nào bị đổi trong lần chạy này. Mỗi đề xuất dưới đây cần một quyết định (D-xxx) trước khi sửa code.

1. **F1.** Tính `citedRefs` của mục từ văn bản của mục **cộng với** các định nghĩa chú thích mà mục đó trích. Cho xác nhận của người phụ trách hết hiệu lực khi một nguồn mục trích bị rút, như §5.6 của thiết kế. Cho regex DOI nhận dấu ngoặc cân bằng. Cân nhắc đưa định nghĩa chú thích vào hash của mục; việc này đổi §3.3 nên cần quyết định riêng.
2. **F2.** Chặn `P` của mục dẫn xuất ở mức của nguồn, như prototype (`P = min(P, capped)` khi mục không có gốc riêng). Chỉ nối dẫn xuất từ mục thật sự được dùng thay vì mọi mục của trang nguồn. Test `a copy never rises above A from A alone` hiện dùng một bản sao chưa review, nên không phủ ca thật.
3. **F3.** Bỏ chứng thực giữa hai đầu khi có đường dẫn xuất giữa chúng, như prototype. Lọc các cạnh `corroborates` đã có resolution trong `scoreInput`.
4. **F4.** Mỗi người một ⚑ cho mỗi phiên bản của mục, kể cả khi ⚑ đó đã bị bác. Giữ giới hạn theo tuần cho các phiên bản khác nhau.
5. **F5.** Đổi `copy_candidates` sang so theo câu: containment shingle cộng tỉ lệ từ có trọng số IDF, w ≈ 0,55, như prototype. Ngưỡng vẫn cần chốt.
6. **Bộ phát hiện mâu thuẫn.** Bỏ dấu chú thích trước khi so số. Coi bộ này là gợi ý thuần cho reviewer: trên dữ liệu này nó không tách được lỗi cài.
7. **Gate `attestation_weights`.** Trước khi bật, gộp mọi người không có nhóm vào một nhóm, hoặc bắt buộc phải có nhóm.
8. **E8b pilot.** Ghi tỉ lệ lỗi cài trên số mục của bản sao wiki cùng với tỉ lệ ✔ sai; ngưỡng 10% đổi chiều giữa hai wiki chỉ vì tỉ lệ này. Hàng xem lại của web chưa có thứ tự kiểm nguồn (gate `recheck_ordering`). Khi làm, dùng "mới sửa, chưa kiểm nguồn trước, giữ trong hàng tới khi được kiểm".

## Giới hạn

- Luật ghi của API được chép lại, không gọi qua HTTP. Nếu API đổi, `lib.mjs` phải đổi theo. Phần nhãn và điểm là code thật.
- Lịch sử bằng chứng của T0 là giả lập, nên tỉ lệ nhãn nền là do mô hình chọn.
- Tấn công A6 dùng hai lần kiểm nguồn trên hai chú thích khác nhau để có hai nhóm gốc. Web không tính cạnh `lab_data` vào số nhóm, khác với prototype.
- Tỉ lệ 2% xác nhận nhầm ở F4 là giả định của credsim, không phải số đo.
- E8b trên stroke dùng nhóm tổng hợp và coi mọi lỗi là "rõ". Mọi tham số hành vi vẫn là giả định của credsim.
