import type { EducationGuideDef, MythFactDef } from './types';

/**
 * Katalog edukasi kanonik Screna (paritas 100% dari Android DigestiveEducationCatalog.kt).
 * Berisi 5 profil penyakit lengkap (P01-P05) dan 15 panduan praktis non-obat (GUIDE_*).
 */

export interface DiseaseEnrichmentPreset {
  overview: string;
  typicalSymptoms: string[];
  causesAndTriggers: string[];
  extraDo: string[];
  extraAvoid: string[];
  doctorVisitSigns: string[];
  emergencySigns: string[];
  mythsVsFacts: MythFactDef[];
  references: string[];
}

export const MOBILE_DISEASE_ENRICHMENTS: Record<string, DiseaseEnrichmentPreset> = {
  "P01": {
    "overview": "GERD (Gastroesophageal Reflux Disease) terjadi ketika katup otot di bagian bawah kerongkongan (sfingter esofagus bawah) melemah atau sering terbuka di luar waktu menelan, sehingga asam lambung dan isi lambung mengalir naik ke kerongkongan. Berbeda dengan dinding lambung yang memiliki lapisan pelindung asam tebal, dinding kerongkongan jauh lebih sensitif sehingga paparan asam berulang menimbulkan sensasi panas terbakar di dada (heartburn) dan rasa asam di tenggorokan.\n\nMenurut pedoman American College of Gastroenterology (ACG 2022) dan NICE, sebagian besar kasus GERD ringan tanpa tanda bahaya dapat dikendalikan melalui perubahan kebiasaan makan, pengaturan posisi tidur, serta pengelolaan berat badan secara konsisten.",
    "typicalSymptoms": [
      "Sensasi panas atau terbakar di belakang tulang dada (heartburn) yang sering terasa menjalar ke leher atau tenggorokan.",
      "Regurgitasi: rasa cairan asam, pahit, atau sisa makanan yang naik kembali ke mulut tanpa didahului muntah hebat.",
      "Keluhan memburuk saat langsung berbaring, membungkuk, atau dalam 1-2 jam setelah makan porsi besar/berlemak.",
      "Sering terbangun malam hari karena dada terasa panas, tenggorokan mengganjal, atau mulut terasa asam saat bangun tidur.",
      "Gejala tambahan di luar saluran cerna yang kadang menyertai: batuk kering berkepanjangan, suara serak di pagi hari, atau sering berdehem."
    ],
    "causesAndTriggers": [
      "Langsung berbaring atau tidur kurang dari 2-3 jam setelah makan, saat itu terbentuk 'kantong asam' (postprandial acid pocket) tepat di puncak isi lambung.",
      "Posisi tidur miring ke sisi kanan, yang secara anatomi membuat muara kerongkongan berada lebih rendah dari cairan lambung.",
      "Makan dalam porsi terlalu besar sekaligus sehingga meningkatkan tekanan di dalam lambung.",
      "Makanan dan minuman pemicu relaksasi katup kerongkongan: gorengan/lemak tinggi, cokelat, kopi/kafein, minuman bersoda, alkohol, makanan sangat pedas atau asam.",
      "Kelebihan berat badan di area perut (obesitas sentral), kehamilan, dan pakaian atau ikat pinggang yang terlalu ketat.",
      "Kebiasaan merokok, nikotin secara langsung melemahkan katup kerongkongan dan mengurangi produksi air liur yang berfungsi menetralkan asam."
    ],
    "extraDo": [
      "Tidur dengan posisi miring ke sisi kiri (left lateral decubitus): studi pH-metri yang dikutip ACG 2022 menunjukkan posisi miring kiri secara nyata mengurangi paparan asam malam hari dibanding miring kanan.",
      "Tinggikan bagian kepala tempat tidur atau gunakan bantal penyangga miring (wedge pillow) setinggi 15-20 cm dari pinggang ke atas, bukan sekadar menumpuk bantal biasa yang hanya menekuk leher.",
      "Beri jeda minimal 2-3 jam antara makan malam terakhir dan waktu berbaring/tidur.",
      "Makan dalam porsi kecil hingga sedang namun lebih sering (5-6 kali sehari) dan kunyah makanan secara perlahan.",
      "Latih pernapasan diafragma (tarik napas dalam lewat hidung hingga perut mengembang, hembuskan perlahan) untuk membantu memperkuat otot sekitar sfingter esofagus dan meredakan stres.",
      "Jaga berat badan ideal, penurunan berat badan bertahap pada individu dengan berat berlebih terbukti kuat menurunkan frekuensi refluks."
    ],
    "extraAvoid": [
      "Hindari makan larut malam, ngemil tepat sebelum tidur, atau langsung rebahan setelah makan siang/malam.",
      "Hindari tidur miring ke sisi kanan bila gejala refluks sering kambuh pada malam hari.",
      "Batasi makanan tinggi lemak/gorengan, santan kental, cokelat, daun mint berlebihan, kopi pekat, minuman berkarbonasi, dan alkohol.",
      "Berhenti merokok dan hindari paparan asap rokok secara aktif maupun pasif.",
      "Hindari memakai celana, korset, atau ikat pinggang ketat yang menekan rongga perut terutama setelah makan."
    ],
    "doctorVisitSigns": [
      "Gejala berlangsung ≥ 14 hari atau sering kambuh (≥ 2 hari per minggu) meski pola makan dan tidur sudah diperbaiki.",
      "Keluhan baru muncul pertama kali pada usia ≥ 50-60 tahun.",
      "Disertai sulit menelan (disfagia), nyeri saat menelan (odinofagia), atau terasa ada makanan tersangkut di dada/tenggorokan.",
      "Berat badan turun tanpa penyebab jelas, muntah berulang, atau tubuh terasa sangat pucat/lemas.",
      "Rutin mengonsumsi obat antinyeri golongan NSAID (ibuprofen, asam mefenamat, diklofenak, aspirin) atau sedang hamil."
    ],
    "emergencySigns": [
      "Nyeri dada berat seperti ditekan, diremas, atau ditindih beban berat yang menjalar ke lengan kiri, bahu, leher, rahang, atau punggung, atau disertai sesak napas dan keringat dingin, bisa merupakan serangan jantung, SEGERA ke IGD / hubungi 119.",
      "Muntah darah merah segar atau muntah berwarna hitam seperti ampas kopi.",
      "BAB berwarna hitam pekat dan lengket seperti aspal (melena)."
    ],
    "mythsVsFacts": [
      {
        "myth": "Semua nyeri dada panas pasti cuma asam lambung (GERD) biasa.",
        "fact": "Nyeri serangan jantung sering terasa mirip nyeri ulu hati atau heartburn. Jika nyeri dada terasa berat/tertekan, menjalar ke lengan/rahang/punggung, atau disertai keringat dingin dan sesak napas, wajib anggap darurat jantung dan segera ke IGD."
      },
      {
        "myth": "Menumpuk 2-3 bantal kepala biasa sudah cukup untuk mencegah asam naik saat tidur.",
        "fact": "Menumpuk bantal biasa sering hanya menekuk leher sementara dada tetap datar dan perut terlipat, sehingga tekanan perut justru meningkat. Yang dianjurkan adalah meninggikan rangka kepala kasur 15-20 cm atau memakai bantal miring (wedge) dari punggung atas."
      },
      {
        "myth": "Minum susu dingin dalam jumlah banyak selalu menyembuhkan GERD.",
        "fact": "Susu penuh lemak (full-cream) memang memberi rasa sejuk sesaat, tetapi kandungan lemaknya memperlambat pengosongan lambung dan dapat memicu produksi asam lanjutan setelahnya."
      }
    ],
    "references": [
      "Katz PO, et al. ACG Clinical Guideline for the Diagnosis and Management of GERD (Am J Gastroenterol, 2022).",
      "NICE Clinical Guideline CG184: Gastro-oesophageal reflux disease and dyspepsia in adults.",
      "Vakil N, et al. Montreal Definition and Classification of GERD (Am J Gastroenterol, 2006).",
      "Kemenkes RI: Panduan Praktik Klinis (PPK) Dokter di FKTP, Refluks Gastroesofageal (Kompetensi 4A)."
    ]
  },
  "P02": {
    "overview": "Dalam bahasa sehari-hari, keluhan perih ulu hati, mual, dan begah sering disebut 'maag'. Secara medis, keluhan ini mencakup dua hal yang berdekatan: Gastritis (peradangan pada lapisan dinding lambung, sering dipicu infeksi bakteri Helicobacter pylori atau iritasi obat antinyeri NSAID) dan Dispepsia Fungsional (keluhan nyeri/begah di perut atas yang timbul karena sensitivitas saraf otak-usus dan perlambatan pengosongan lambung meski tidak ada luka tampak).\n\nKeduanya tidak dapat dibedakan hanya dari gejala semata tanpa pemeriksaan medis. Untuk keluhan ringan tanpa tanda bahaya, langkah awal difokuskan pada perbaikan keteraturan makan, pemilihan makanan ramah lambung, manajemen stres, serta menghindari pemicu iritasi lambung.",
    "typicalSymptoms": [
      "Nyeri, perih, rasa terbakar, atau rasa melilit di ulu hati (perut bagian atas tengah, tepat di bawah tulang dada).",
      "Perut terasa cepat kenyang padahal baru makan beberapa suap.",
      "Rasa begah, kembung, atau perut terasa penuh berkepanjangan setelah makan.",
      "Mual, ingin muntah, sering bersendawa, atau nafsu makan menurun.",
      "Keluhan sering terasa lebih jelas saat perut kosong lama, setelah telat makan, atau sesudah makan makanan berlemak/pedas."
    ],
    "causesAndTriggers": [
      "Penggunaan obat antinyeri golongan NSAID secara rutin atau berulang (seperti ibuprofen, asam mefenamat, diklofenak, meloksikam, naproksen, aspirin) atau jamu pegal linu yang mengikis lapisan pelindung mukosa lambung.",
      "Infeksi bakteri Helicobacter pylori yang hidup di lapisan mukosa lambung dan menular melalui makanan/air kurang higienis.",
      "Pola makan tidak teratur, sering melewatkan waktu makan, atau makan porsi sangat besar sekaligus.",
      "Stres psikologis, kecemasan, dan kurang tidur yang meningkatkan kepekaan saraf lambung melalui jalur komunikasi otak-usus (gut-brain axis).",
      "Konsumsi berlebihan makanan berlemak tinggi, gorengan, makanan sangat pedas/asam, kafein pekat, alkohol, serta kebiasaan merokok."
    ],
    "extraDo": [
      "Makan secara teratur pada jam yang konsisten dalam porsi kecil hingga sedang (5-6 kali sehari) agar lambung tidak kosong terlalu lama dan tidak terlalu penuh.",
      "Pilih makanan lembut, rendah lemak, dan mudah dicerna (nasi tim, bubur, oatmeal, pisang matang, tahu/tempe kukus, ikan/ayam tanpa kulit yang direbus/dikukus).",
      "Kelola stres dan kelelahan secara aktif: tidur cukup 7-8 jam, berjalan santai, atau latihan relaksasi pernapasan, stres terbukti memperberat nyeri ulu hati.",
      "Jaga kebersihan tangan (cuci tangan pakai sabun sebelum makan) dan kebersihan makanan/air untuk menurunkan risiko paparan H. pylori.",
      "Catat pemicu pribadi (makanan, jam makan, tingkat stres) untuk membantu mengenali pola kambuh dan mempermudah evaluasi bila perlu ke dokter."
    ],
    "extraAvoid": [
      "Jangan mengonsumsi obat antinyeri golongan NSAID atau jamu pegal linu tanpa anjuran dokter, bila membutuhkan pereda nyeri, konsultasikan pilihan yang aman untuk lambung kepada dokter atau apoteker.",
      "Hindari makan porsi besar tinggi lemak (gorengan, santan kental, daging berlemak) karena memperlambat pengosongan lambung dan memicu begah.",
      "Batasi kopi pekat (terutama saat perut kosong), minuman berenergi, minuman bersoda, alkohol, serta makanan terlalu pedas dan asam.",
      "Berhenti merokok karena nikotin memperlambat penyembuhan dinding lambung dan meningkatkan risiko tukak.",
      "Jangan mengabaikan gejala bila keluhan terus berulang lebih dari 2 minggu."
    ],
    "doctorVisitSigns": [
      "Keluhan berlangsung ≥ 14 hari atau berulang terus-menerus meski pola makan sudah diperbaiki.",
      "Keluhan dispepsia/maag baru muncul pertama kali pada usia ≥ 50-60 tahun.",
      "Sedang rutin mengonsumsi obat antinyeri NSAID atau pengencer darah.",
      "Disertai tanda waspada: sulit menelan, berat badan turun tanpa sebab jelas, muntah berulang, pucat/lemas ekstrem (curiga anemia), atau nyeri ulu hati menjalar tembus ke punggung.",
      "Memerlukan pemeriksaan non-invasif H. pylori atau evaluasi medis lanjutan oleh dokter."
    ],
    "emergencySigns": [
      "Muntah darah merah segar atau muntahan hitam kecokelatan seperti ampas kopi (tanda perdarahan lambung).",
      "BAB berwarna hitam pekat, lengket, dan berbau tajam seperti aspal (melena).",
      "Nyeri ulu hati mendadak sangat hebat seperti ditusuk disertai perut keras seperti papan (curiga tukak lambung pecah/perforasi).",
      "Nyeri ulu hati disertai nyeri dada tertekan, sesak napas, atau keringat dingin (waspada jantung)."
    ],
    "mythsVsFacts": [
      {
        "myth": "Gastritis atau maag pasti disebabkan semata-mata oleh makan pedas dan telat makan.",
        "fact": "Makanan pedas dan telat makan memang dapat memicu perih, tetapi penyebab utama gastritis kronis dan tukak lambung yang sebenarnya adalah infeksi bakteri H. pylori dan pemakaian rutin obat antinyeri NSAID."
      },
      {
        "myth": "Jika ulu hati sering perih, pasti lambungnya sudah luka parah dan wajib langsung endoskopi.",
        "fact": "Sebagian besar keluhan ulu hati kronis pada usia muda tanpa tanda bahaya adalah dispepsia fungsional dengan dinding lambung yang tampak normal. Menurut ACG & NICE, endoskopi segera diprioritaskan bagi usia ≥ 60 tahun atau bila ada tanda waspada."
      },
      {
        "myth": "Boleh minum obat pegal linu/antinyeri bebas untuk meredakan nyeri ulu hati.",
        "fact": "Justru sangat berbahaya! Obat antinyeri golongan NSAID mengikis lapisan pelindung lambung dan bisa memicu perdarahan lambung atau memperparah maag."
      }
    ],
    "references": [
      "Moayyedi P, et al. ACG and CAG Clinical Guideline: Management of Dyspepsia (Am J Gastroenterol, 2017).",
      "NICE Clinical Guideline CG184: Dyspepsia and gastro-oesophageal reflux disease in adults.",
      "Stanghellini V, et al. Rome IV Criteria: Gastroduodenal Disorders (Gastroenterology, 2016).",
      "Kemenkes RI: Panduan Praktik Klinis (PPK) Dokter di FKTP, Gastritis & Dispepsia (Kompetensi 4A)."
    ]
  },
  "P03": {
    "overview": "Diare akut menurut WHO adalah buang air besar (BAB) dengan tinja cair atau lembek berair (Skala Bristol tipe 6-7) sebanyak 3 kali atau lebih dalam 24 jam dan berlangsung kurang dari 14 hari. Sebagian besar diare akut disebabkan oleh infeksi virus atau bakteri dari makanan dan minuman yang terkontaminasi (gastroenteritis akut), serta dapat pula dipicu intoleransi makanan atau efek samping antibiotik.\n\nBahaya utama diare akut bukanlah frekuensi BAB-nya semata, melainkan kehilangan cairan dan garam elektrolit tubuh (dehidrasi) yang dapat terjadi cepat, terutama pada balita, lansia, dan ibu hamil. Karena itu, fokus terpenting penanganan awal adalah penggantian cairan sesegera mungkin dan tetap memberi asupan nutrisi.",
    "typicalSymptoms": [
      "BAB cair atau lembek berair ≥ 3 kali dalam 24 jam (Bristol tipe 6-7).",
      "Perut terasa kram, mulas, atau melilit yang sering muncul menjelang BAB.",
      "Dapat disertai mual, muntah, perut kembung, atau nafsu makan menurun.",
      "Kadang disertai demam ringan hingga tinggi (≥ 37,5 °C atau ≥ 38,5 °C bila infeksi bakteri/radang).",
      "Tanda awal kekurangan cairan: haus berlebih, mulut/bibir terasa kering, tubuh lemas, dan warna urine menjadi kuning pekat."
    ],
    "causesAndTriggers": [
      "Infeksi virus (seperti Norovirus, Rotavirus) atau bakteri/parasit dari makanan mentah/setengah matang, makanan basi, jajanan kurang higienis, atau air minum yang tidak dimasak.",
      "Kejadian bersama (keracunan makanan): beberapa orang yang menyantap hidangan sama mengalami diare/mual dalam waktu berdekatan.",
      "Riwayat konsumsi antibiotik dalam 3 bulan terakhir yang mengganggu bakteri baik usus dan memicu pertumbuhan berlebih bakteri Clostridioides difficile.",
      "Bepergian ke daerah baru dengan standar sanitasi air/makanan berbeda (travelers' diarrhea).",
      "Intoleransi makanan (misalnya laktosa pada susu) atau alergi makanan tertentu."
    ],
    "extraDo": [
      "Mulai penggantian cairan SEGERA sejak BAB cair pertama: minum larutan rehidrasi oral (Oralit sesuai takaran pada kemasan), air matang, atau kuah sup bening setiap selesai BAB cair.",
      "Minum sedikit demi sedikit tetapi sering (misalnya tiap beberapa menit dengan sendok atau tegukan kecil) bila disertai mual agar tidak memicu muntah.",
      "Lanjutkan makan lebih awal (early refeeding, dalam 4-6 jam setelah rehidrasi berjalan): pilih makanan lunak mudah cerna seperti bubur, nasi tim, pisang, roti panggang, kentang rebus, atau sup ayam rendah lemak, JANGAN memuasakan tubuh!",
      "Pada bayi/balita yang masih menyusu: TERUSKAN pemberian ASI sesering yang diinginkan anak sepanjang episode diare.",
      "Cuci tangan menggunakan sabun dan air mengalir minimal 20 detik setiap selesai dari toilet, mengganti popok, dan sebelum menyiapkan/menyantap makanan untuk mencegah penularan ke anggota keluarga.",
      "Pantau frekuensi dan warna buang air kecil setiap 4-6 jam sebagai indikator sederhana kecukupan cairan tubuh."
    ],
    "extraAvoid": [
      "Jangan meminum antibiotik sisa atau membeli antibiotik sendiri tanpa pemeriksaan dokter, mayoritas diare akut disebabkan virus sehingga antibiotik tidak berguna dan justru merusak flora usus.",
      "Jangan mengonsumsi obat penghenti diare sembarangan bila diare disertai demam tinggi atau darah/lendir pada tinja, karena menahan keluarnya kuman/toksin dapat memperburuk infeksi usus.",
      "Hindari minuman sangat manis (jus kemasan, soda, teh manis pekat, minuman energi) karena kadar gula tinggi menarik air ke dalam usus dan memperparah diare (diare osmotik).",
      "Hindari sementara susu tinggi laktosa, makanan berminyak/gorengan, pedas, serta minuman berkafein atau beralkohol hingga BAB kembali normal.",
      "Jangan menunda ke fasilitas kesehatan bila diare dialami balita, lansia ≥ 60 tahun, ibu hamil, atau penderita penyakit kronis."
    ],
    "doctorVisitSigns": [
      "Diare berlangsung ≥ 3 hari (≥ 48-72 jam) tanpa tanda perbaikan.",
      "Disertai demam (≥ 37,5 °C, terutama demam tinggi ≥ 38,5 °C).",
      "Muncul setelah konsumsi antibiotik dalam 3 bulan terakhir (waspada infeksi C. difficile).",
      "Orang lain yang menyantap makanan yang sama juga ikut mengalami diare/mual.",
      "Dialami oleh kelompok rentan: balita (< 5 tahun), lansia (≥ 60 tahun), ibu hamil, atau penderita penyakit kronis/imun rendah.",
      "Disertai muntah berulang sehingga asupan cairan sulit masuk."
    ],
    "emergencySigns": [
      "Tanda dehidrasi berat: sangat lemas/mengantuk/penurunan kesadaran, pusing seperti mau pingsan saat berdiri, tidak bisa minum sama sekali, mata tampak cekung, tidak buang air kecil > 8 jam, atau cubitan kulit perut kembali lambat (≥ 2 detik).",
      "BAB disertai darah merah segar yang banyak, lendir bercampur darah, atau tinja hitam pekat seperti aspal.",
      "Nyeri perut yang sangat hebat terus-menerus atau nyeri tajam di perut kanan bawah (waspada usus buntu yang menyamar sebagai diare)."
    ],
    "mythsVsFacts": [
      {
        "myth": "Saat diare sebaiknya berhenti makan dan mengurangi minum supaya BAB tidak makin sering.",
        "fact": "SANGAT BERBAHAYA! Menghentikan minum justru mempercepat dehidrasi berat, dan memuasakan tubuh memperlambat pemulihan sel dinding usus. WHO dan WGO menganjurkan rehidrasi segera dan melanjutkan makanan lunak sesegera mungkin."
      },
      {
        "myth": "Semua diare harus langsung diobati dengan antibiotik agar cepat sembuh.",
        "fact": "Sebagian besar diare akut disebabkan oleh virus yang akan sembuh sendiri dengan cairan dan nutrisi dalam 2-3 hari. Antibiotik tidak membunuh virus, memicu resistensi, dan malah bisa menyebabkan diare C. difficile."
      },
      {
        "myth": "Minuman bersoda atau jus buah manis cocok menggantikan cairan saat diare.",
        "fact": "Minuman berkadar gula tinggi tidak memiliki keseimbangan elektrolit yang tepat dan bersifat hiperosmolar sehingga justru menarik lebih banyak cairan ke dalam usus dan membuat diare tambah cair."
      }
    ],
    "references": [
      "Riddle MS, et al. ACG Clinical Guideline: Diagnosis, Treatment, and Prevention of Acute Diarrheal Infections in Adults (Am J Gastroenterol, 2016).",
      "World Gastroenterology Organisation (WGO) Global Guidelines: Acute Diarrhea in Adults and Children.",
      "WHO Guidelines: Treatment of Diarrhoea & Five Keys to Safer Food Manual.",
      "Kemenkes RI: Panduan Praktik Klinis (PPK) Dokter di FKTP, Gastroenteritis Akut (Kompetensi 4A)."
    ]
  },
  "P04": {
    "overview": "Konstipasi (sembelit) adalah gangguan buang air besar yang ditandai oleh frekuensi BAB jarang (< 3 kali seminggu), tinja berbentuk keras/berbutir kering (Skala Bristol tipe 1-2), keharusan mengejan kuat, atau rasa BAB tidak tuntas. Konstipasi bukan hanya soal 'berapa hari tidak BAB', melainkan juga konsistensi tinja dan kenyamanan saat mengeluarkannya.\n\nMenurut kriteria Rome IV dan pedoman gabungan AGA/ACG, pondasi utama penanganan konstipasi ringan adalah kombinasi 4 pilar non-farmakologis: peningkatan serat secara bertahap, kecukupan cairan, optimalisasi postur BAB dan refleks alami usus, serta aktivitas fisik teratur.",
    "typicalSymptoms": [
      "Frekuensi buang air besar kurang dari 3 kali dalam seminggu.",
      "Tinja keras, kering, berbentuk bulat-bulat seperti kacang atau menggumpal (Skala Bristol tipe 1-2).",
      "Harus mengejan kuat atau berlama-lama di toilet saat BAB.",
      "Rasa masih ada sisa tinja yang mengganjal atau BAB terasa tidak tuntas setelah selesai.",
      "Perut terasa penuh, begah, kembung, atau tidak nyaman di perut bagian bawah."
    ],
    "causesAndTriggers": [
      "Kurangnya asupan serat makanan (sayur, buah utuh, biji-bijian) dan kurang minum air putih.",
      "Kurang aktivitas fisik, terlalu banyak duduk, atau tirah baring lama sehingga gerakan usus melambat.",
      "Kebiasaan menunda atau menahan keinginan BAB (misalnya saat sibuk bekerja atau di perjalanan) yang lama-kelamaan menumpulkan refleks alami rektum.",
      "Perubahan rutinitas harian, stres, kehamilan, atau perjalanan jauh.",
      "Efek samping obat atau suplemen tertentu: suplemen zat besi, suplemen kalsium, antasida berbahan aluminium, beberapa obat antinyeri, obat antihipertensi tertentu, atau antidepresan."
    ],
    "extraDo": [
      "Tingkatkan asupan serat secara BERTAHAP menuju target 20-30 gram/hari selama beberapa minggu (jangan langsung mendadak agar tidak kembung): padukan serat larut pelunak tinja (oatmeal, chia, apel/pir dengan kulit, pepaya, alpukat, kacang-kacangan) dan serat tak larut penambah volume (sayuran hijau, beras merah, roti gandum utuh).",
      "WAJIB imbangi peningkatan serat dengan minum air putih minimal 1,5-2 liter per hari (kecuali ada pembatasan cairan dari dokter untuk kondisi jantung/ginjal), serat tanpa cukup air justru membuat tinja makin keras.",
      "Perbaiki biomekanik postur BAB: gunakan posisi jongkok atau letakkan bangku kecil penyangga kaki di depan kloset duduk agar lutut lebih tinggi dari pinggul (sudut fleksi ~35°). Posisi ini melemaskan otot puborectalis dan meluruskan jalur pembuangan sehingga tidak perlu mengejan keras.",
      "Manfaatkan Refleks Gastrokolik alami: biasakan duduk santai di toilet selama 5-10 menit sekitar 15-30 menit setelah sarapan pagi (atau setelah minum air hangat), saat usus besar berkontraksi paling aktif.",
      "Aktif bergerak minimal 20-30 menit per hari (jalan cepat, peregangan, bersepeda ringan) untuk merangsang gerak peristaltik usus.",
      "Bila sembelit muncul setelah mulai suplemen/obat baru (zat besi, kalsium, antasida), diskusikan penyesuaiannya dengan dokter atau apoteker, jangan menghentikan obat rutin secara sepihak."
    ],
    "extraAvoid": [
      "Jangan menunda atau menahan keinginan BAB ketika sinyal sudah muncul.",
      "Jangan mengejan terlalu keras atau duduk terlalu lama (> 10 menit sambil bermain ponsel di toilet), karena dapat memicu wasir (hemoroid) dan luka robek anus (fisura ani).",
      "Hindari pemakaian obat pencahar stimulan secara rutin tanpa pengawasan dokter, penggunaan jangka panjang dapat membuat usus bergantung pada rangsangan obat.",
      "Kurangi pola makan tinggi makanan ultra-olahan (fast food, gorengan, camilan rendah serat).",
      "Jangan langsung menaikkan serat dari rendah ke 30 gram dalam sehari tanpa penyesuaian cairan karena bisa menyebabkan kembung dan kram hebat."
    ],
    "doctorVisitSigns": [
      "Sembelit berlangsung ≥ 21 hari (3 minggu) atau tidak membaik meski pola makan, cairan, dan postur BAB sudah diperbaiki.",
      "Sembelit baru muncul mendadak atau pola BAB berubah drastis, terutama pada usia ≥ 50 tahun.",
      "Disertai penurunan berat badan tanpa sebab jelas, tubuh sangat pucat/lemas (curiga anemia), atau muntah berulang.",
      "Memiliki riwayat keluarga kanker usus besar atau penyakit radang usus (IBD).",
      "Terjadi pada anak kecil, lansia ≥ 60 tahun, atau ibu hamil dengan keluhan mengganggu."
    ],
    "emergencySigns": [
      "Sembelit disertai nyeri perut yang sangat hebat, perut tampak membesar/kaku seperti papan, muntah berulang, dan sama sekali tidak bisa buang angin (kentut), curiga sumbatan usus (ileus/obstruksi), SEGERA ke IGD.",
      "BAB disertai darah merah segar yang banyak atau tinja berwarna hitam pekat seperti aspal."
    ],
    "mythsVsFacts": [
      {
        "myth": "Orang sehat wajib BAB setiap hari; kalau tidak BAB 1 hari berarti sudah sembelit.",
        "fact": "Frekuensi BAB normal bervariasi luas antara 3 kali sehari hingga 3 kali seminggu, selama tinja lunak (Bristol tipe 3-5) dan keluar tanpa mengejan keras."
      },
      {
        "myth": "Makin banyak makan serat sekaligus, sembelit pasti langsung sembuh dalam sehari.",
        "fact": "Menaikkan serat secara mendadak tanpa minum air yang cukup justru memicu penumpukan gas, kembung hebat, dan bahkan memperparah sumbatan tinja. Serat harus dinaikkan bertahap bersama cairan yang memadai."
      },
      {
        "myth": "Obat pencahar bebas aman diminum tiap hari untuk melancarkan BAB.",
        "fact": "Penggunaan rutin pencahar stimulan tanpa arahan dokter dapat melemahkan refleks alami otot usus besar dan menimbulkan ketergantungan pencahar, serta berisiko menutupi penyebab medis yang serius."
      }
    ],
    "references": [
      "Chang L, et al. AGA-ACG Clinical Practice Guideline: Pharmacological & Lifestyle Management of Chronic Idiopathic Constipation (Gastroenterology / Am J Gastroenterol, 2023).",
      "Mearin F, et al. Rome IV Criteria: Bowel Disorders (Gastroenterology, 2016).",
      "World Gastroenterology Organisation (WGO) Global Guidelines: Constipation.",
      "Kemenkes RI: Panduan Praktik Klinis (PPK) Dokter di FKTP, Konstipasi (Kompetensi 4A)."
    ]
  },
  "P05": {
    "overview": "Apendisitis akut adalah peradangan mendadak pada usus buntu (apendiks), kantong kecil berbentuk jari yang menempel di pangkal usus besar sisi kanan bawah perut. Kondisi ini biasanya terjadi akibat tersumbatnya rongga usus buntu oleh gumpalan feses keras (fekolit) atau pembengkakan jaringan limfoid setelah infeksi, sehingga memicu pembengkakan, penurunan aliran darah, dan pertumbuhan bakteri cepat.\n\nApendisitis akut adalah KEGAWATDARURATAN BEDAH (Kompetensi 3B di PPK FKTP: wajib segera dirujuk ke IGD rumah sakit). Tanpa penanganan medis segera, usus buntu yang meradang dapat pecah (perforasi) dalam 48-72 jam dan menyebarkan infeksi ke seluruh rongga perut (peritonitis) yang mengancam jiwa. TIDAK ADA perawatan mandiri di rumah untuk kecurigaan apendisitis.",
    "typicalSymptoms": [
      "Pola nyeri klasik (fase awal/viseral): nyeri tumpul atau tidak nyaman bermula di sekitar pusar atau ulu hati selama beberapa jam (12-24 jam pertama).",
      "Migrasi nyeri (fase somatik): nyeri kemudian berpindah dan menetap tajam di perut kanan bawah (titik McBurney, antara pusar dan tulang pinggul kanan).",
      "Nyeri kanan bawah bertambah tajam saat berjalan, melompat, batuk, tertawa, terkena guncangan kendaraan, atau saat area tersebut ditekan.",
      "Hilangnya nafsu makan (anoreksia, salah satu tanda dini yang sangat sering muncul), diikuti mual dan kadang muntah setelah nyeri dimulai.",
      "Demam ringan hingga sedang (≥ 37,5 °C) yang dapat meningkat bila peradangan memberat.",
      "WASPADA GEJALA ATIPIKAL: pada ibu hamil nyeri bisa terasa lebih tinggi di sisi kanan atas/pinggang karena rahim mendorong usus buntu; pada anak kecil atau lansia nyeri sering samar dan bisa disertai diare atau sulit melokalisasi nyeri."
    ],
    "causesAndTriggers": [
      "Sumbatan rongga usus buntu oleh gumpalan feses yang mengeras (fekolit).",
      "Pembengkakan jaringan limfoid pada dinding usus buntu akibat reaksi terhadap infeksi virus atau infeksi saluran cerna/pernapasan sebelumnya.",
      "Peradangan dinding usus yang menyebabkan pembengkakan dan penyumbatan aliran cairan di dalam apendiks."
    ],
    "extraDo": [
      "SEGERA menuju Instalasi Gawat Darurat (IGD) rumah sakit terdekat yang memiliki fasilitas bedah, atau hubungi layanan darurat 119.",
      "Berbaring dalam posisi paling nyaman (biasanya miring atau telentang dengan lutut sedikit ditekuk untuk mengurangi regangan dinding perut) sambil menunggu transportasi ke IGD.",
      "Catat waktu pertama kali nyeri muncul dan JAM TERAKHIR MAKAN/MINUM untuk disampaikan kepada dokter IGD.",
      "Bawa ringkasan PDF hasil skrining Screna, daftar obat rutin, serta riwayat alergi agar mempercepat proses anamnesis dan triase di IGD."
    ],
    "extraAvoid": [
      "JANGAN makan atau minum apa pun terlebih dahulu (puasa/NPO): bila dokter memutuskan tindakan operasi darurat dengan bius umum, lambung yang penuh meningkatkan risiko tersedak/aspirasi berbahaya.",
      "JANGAN minum obat pencahar atau melakukan enema: merangsang gerakan usus meningkatkan tekanan di dalam usus buntu yang bengkak dan mempercepat risiko PECAH (perforasi).",
      "JANGAN minum obat pereda nyeri kuat atau antinyeri sebelum diperiksa dokter IGD: dapat menyamarkan rasa nyeri dan ketegangan perut (masking symptoms) sehingga mengaburkan penilaian dokter.",
      "JANGAN mengompres perut dengan air panas/bantal pemanas dan JANGAN memijat atau mengurut perut: panas meningkatkan aliran darah lokal dan pijatan mekanis dapat memicu pecahnya usus buntu.",
      "JANGAN menunda berangkat ke IGD hanya karena nyeri sempat mereda sebentar, pada beberapa kasus, nyeri yang mendadak terasa berkurang sejenak diikuti demam tinggi justru bisa menandakan usus buntu baru saja pecah!"
    ],
    "doctorVisitSigns": [
      "Setiap kecurigaan apendisitis akut TIDAK menunggu jadwal poliklinik biasa, langsung evaluasi di IGD rumah sakit."
    ],
    "emergencySigns": [
      "Nyeri berpindah dari sekitar pusar/ulu hati ke perut kanan bawah dan bertambah tajam saat bergerak, batuk, atau ditekan, SEGERA ke IGD / 119.",
      "Nyeri perut kanan bawah disertai demam, mual/muntah, atau tidak nafsu makan.",
      "Perut teraba kaku/keras seperti papan, nyeri menyebar ke seluruh perut, demam tinggi, atau penderita tampak sangat lemas/pucat (tanda bahaya perforasi/peritonitis).",
      "Pada perempuan usia reproduktif: nyeri perut bawah hebat disertai telat haid atau perdarahan jalan lahir (perlu segera disingkirkan kehamilan ektopik di IGD)."
    ],
    "mythsVsFacts": [
      {
        "myth": "Radang usus buntu disebabkan oleh kebiasaan makan biji cabai, biji jambu, atau makanan pedas.",
        "fact": "MITOS! Menurut NHS dan Mayo Clinic, mayoritas kasus apendisitis disebabkan oleh sumbatan feses keras (fekolit) atau pembengkakan jaringan limfoid pasca-infeksi. Biji buah/cabai sangat jarang menjadi penyebab langsung."
      },
      {
        "myth": "Mengompres perut dengan botol air panas atau dipijat akan membantu meredakan nyeri usus buntu.",
        "fact": "SANGAT BERBAHAYA! Kompres panas dan pijatan pada perut yang dicurigai usus buntu meningkatkan risiko pecahnya usus buntu (perforasi) dan peritonitis yang mengancam nyawa."
      },
      {
        "myth": "Kalau nyeri perut kanan bawah sempat mereda setelah minum obat pereda nyeri, berarti sudah aman.",
        "fact": "Salah! Obat pereda nyeri hanya menutupi gejala sementara radang tetap berlanjut, dan meredanya nyeri secara mendadak bahkan bisa menjadi tanda bahaya usus buntu pecah sebelum rasa nyeri menyebar ke seluruh perut."
      }
    ],
    "references": [
      "Di Saverio S, et al. WSES Jerusalem Guidelines for Diagnosis and Treatment of Acute Appendicitis (World J Emerg Surg, 2020).",
      "Alvarado A. A practical score for the early diagnosis of acute appendicitis (Ann Emerg Med, 1986).",
      "NHS & Mayo Clinic Patient Guide: Acute Appendicitis, Symptoms, Causes, and Emergency Care.",
      "Kemenkes RI: Panduan Praktik Klinis (PPK) Dokter di FKTP, Apendisitis Akut (Kompetensi 3B, Wajib Rujuk IGD)."
    ]
  }
};

export const MOBILE_DEFAULT_EDUCATION_GUIDES: EducationGuideDef[] = [
  {
    "code": "GUIDE_RED_FLAGS",
    "category": "SAFETY",
    "badgeLabel": "Darurat · IGD / 119",
    "title": "Mengenal 7 Tanda Bahaya Pencernaan (Kapan Wajib ke IGD)",
    "shortDescription": "Panduan cepat mengenali 7 gejala gawat darurat (perdarahan, dehidrasi berat, perut akut, nyeri dada kardiak, obstetri, dan anafilaksis) yang tidak boleh ditunda.",
    "overview": "Tidak semua keluhan perut atau dada dapat dipantau di rumah. Dalam triase klinis (ACG, NICE, WGO, WSES, NIAID), ada 7 tanda bahaya ('red flags') yang menjadi prioritas absolut: jika salah satunya muncul, pasien wajib segera menuju IGD rumah sakit terdekat atau menghubungi 119 tanpa menunggu hasil pemantauan mandiri.",
    "readMinutes": 4,
    "sections": [
      {
        "heading": "1. Perdarahan Saluran Cerna Atas & Bawah (G17 & G18)",
        "summary": "Kehilangan darah dari saluran cerna dapat menurunkan tekanan darah dengan cepat.",
        "points": [
          "Muntah darah merah segar atau muntahan hitam kecokelatan seperti ampas kopi (hematemesis), menandakan perdarahan dari kerongkongan atau lambung.",
          "BAB berdarah merah segar dalam jumlah banyak (hematokezia) atau tinja hitam pekat, lengket, berbau khas seperti aspal (melena).",
          "Tindakan sambil menuju IGD: baringkan penderita miring bila mual/muntah agar tidak tersedak, jangan beri makan/minum, dan segera hubungi 119."
        ]
      },
      {
        "heading": "2. Dehidrasi Berat (G19)",
        "summary": "Kekurangan cairan berat mengganggu aliran darah ke otak, ginjal, dan jantung.",
        "points": [
          "Sangat lemas, mengantuk berlebihan, bingung, atau pusing seperti mau pingsan saat berdiri.",
          "Sama sekali tidak mampu minum karena muntah terus-menerus.",
          "Tidak buang air kecil lebih dari 8 jam (atau popok kering > 6-8 jam pada bayi/balita), mata cekung, cubitan kulit kembali sangat lambat (≥ 2 detik)."
        ]
      },
      {
        "heading": "3. Abdomen Akut & Sumbatan Usus (G20)",
        "summary": "Menandakan kemungkinan usus pecah, peritonitis, atau sumbatan total usus.",
        "points": [
          "Nyeri perut luar biasa hebat yang menetap dan terus memburuk.",
          "Dinding perut terasa tegang dan keras seperti papan saat disentuh.",
          "Perut membesar disertai tidak bisa buang angin (kentut) dan tidak bisa BAB sama sekali."
        ]
      },
      {
        "heading": "4. Nyeri Dada Curiga Jantung (G21)",
        "summary": "Serangan jantung bagian bawah (inferior MI) sering disalahartikan sebagai sakit maag/GERD.",
        "points": [
          "Nyeri dada berat seperti ditekan, diremas, atau ditindih beban berat, terutama yang menjalar ke lengan kiri, bahu, leher, rahang, atau punggung.",
          "Disertai sesak napas, keringat dingin membasahi tubuh, mual mendadak, atau pusing mau pingsan.",
          "Jangan mengemudi sendiri ke rumah sakit; segera hubungi 119 atau minta orang lain mengantar ke IGD."
        ]
      },
      {
        "heading": "5. Kegawatan Obstetri / Kehamilan Ektopik (G22)",
        "summary": "Khusus perempuan usia reproduktif (12-50 tahun).",
        "points": [
          "Nyeri perut bagian bawah yang hebat atau tajam satu sisi disertai telat haid, kemungkinan hamil, atau perdarahan dari jalan lahir.",
          "Kehamilan di luar kandungan (ektopik) yang pecah dapat menyebabkan perdarahan dalam rongga perut yang mengancam jiwa dan butuh penanganan IGD segera."
        ]
      },
      {
        "heading": "6. Reaksi Alergi Berat / Anafilaksis (G23)",
        "summary": "Reaksi alergi sistemik yang berkembang dalam hitungan menit setelah paparan makanan atau obat.",
        "points": [
          "Gejala perut (kram hebat, muntah mendadak) setelah makan/minum/minum obat yang disertai salah satu tanda berikut: bengkak bibir/lidah/kelopak mata, biduran/gatal luas, sesak napas atau napas berbunyi mengi, suara serak, atau pusing seperti mau pingsan.",
          "Segera hentikan paparan makanan/obat tersebut, baringkan dengan kaki sedikit ditinggikan (kecuali bila sesak, posisikan setengah duduk), ikuti rencana tindakan alergi dokter bila ada, dan SEGERA hubungi 119."
        ]
      }
    ],
    "references": [
      "ACG 2022, NICE CG184, WGO Acute Diarrhea, WSES 2020, NIAID/FAAN Anaphylaxis Criteria (Sampson et al., 2006)."
    ]
  },
  {
    "code": "GUIDE_COMPARE",
    "category": "PRACTICAL",
    "badgeLabel": "Perbandingan Cepat",
    "title": "Beda GERD, Maag (Gastritis), dan Radang Usus Buntu",
    "shortDescription": "Ketiganya sama-sama bisa berawal dari nyeri di perut atas atau ulu hati. Pelajari pola lokasi, sifat nyeri, pemicu, dan tingkat urgensinya agar tidak salah langkah.",
    "overview": "Banyak pasien mengira semua nyeri di bagian tengah atas perut adalah 'maag biasa'. Padahal, GERD, Gastritis/Dispepsia, dan fase awal Apendisitis Akut (radang usus buntu) bisa terasa mirip pada jam-jam pertama. Mengenali perbedaannya membantu Anda mengambil tindakan yang aman.",
    "readMinutes": 4,
    "sections": [
      {
        "heading": "1. Lokasi & Perpindahan Nyeri",
        "points": [
          "GERD: sensasi panas/terbakar di belakang tulang dada yang terasa NAIK ke arah tenggorokan atau mulut.",
          "Gastritis / Maag: nyeri, perih, atau begah yang MENETAP di ulu hati (perut atas tengah, tepat di bawah tulang dada).",
          "Apendisitis Akut (Usus Buntu): awalnya samar di sekitar pusar atau ulu hati, lalu dalam 12-24 jam BERPINDAH dan MENETAP tajam di perut KANAN BAWAH."
        ]
      },
      {
        "heading": "2. Pemicu yang Memperberat Keluhan",
        "points": [
          "GERD: memburuk setelah makan porsi besar/berlemak, langsung berbaring, membungkuk, atau tidur miring kanan.",
          "Gastritis / Maag: memburuk saat telat makan, perut kosong lama, stres, atau setelah minum kopi/pedas/obat antinyeri NSAID.",
          "Apendisitis Akut: memburuk tajam saat BERJALAN, BATUK, tertawa, terguncang di jalan, atau saat perut kanan bawah ditekan."
        ]
      },
      {
        "heading": "3. Gejala Penyerta Khas",
        "points": [
          "GERD: rasa asam/pahit di mulut, cairan makanan terasa naik kembali (regurgitasi), suara serak pagi hari.",
          "Gastritis / Maag: mual, kembung/begah, cepat kenyang meski baru makan sedikit, sering bersendawa.",
          "Apendisitis Akut: hilangnya nafsu makan (anoreksia) sejak awal, mual/muntah yang muncul setelah nyeri, dan demam (≥ 37,5 °C)."
        ]
      },
      {
        "heading": "4. Tingkat Urgensi Penanganan",
        "points": [
          "GERD & Gastritis ringan (< 14 hari tanpa tanda bahaya/NSAID/kelompok rentan): Rawat Mandiri (T3) dan pantau; bila ≥ 14 hari atau berisiko → Konsultasi Dokter (T2).",
          "Apendisitis Akut: SELALU GAWAT DARURAT (T1), wajib segera ke IGD rumah sakit, tanpa perawatan mandiri di rumah!"
        ]
      }
    ],
    "mythsVsFacts": [
      {
        "myth": "Jika nyeri dimulai dari ulu hati, pasti itu maag dan tidak mungkin usus buntu.",
        "fact": "Salah! Pada fase awal, nyeri radang usus buntu sering kali terasa samar di ulu hati atau sekitar pusar sebelum berpindah ke perut kanan bawah. Itulah mengapa Screna tetap menanyakan nyeri kanan bawah sebagai pemeriksaan keselamatan."
      }
    ],
    "references": [
      "ACG GERD Guideline 2022; Rome IV Gastroduodenal Disorders; WSES Acute Appendicitis Guideline 2020."
    ]
  },
  {
    "code": "GUIDE_BRISTOL",
    "category": "PRACTICAL",
    "badgeLabel": "Panduan Feses",
    "title": "Panduan Lengkap Skala Tinja Bristol (1-7) & Arti Warna Feses",
    "shortDescription": "Memahami arti bentuk tinja tipe 1-7 serta perubahan warna feses (hitam aspal, merah segar, pucat seperti dempul) untuk deteksi dini masalah pencernaan.",
    "overview": "Bentuk dan warna tinja adalah cerminan langsung kecepatan gerak usus (transit kolon) dan kesehatan saluran cerna. Skala Tinja Bristol (Bristol Stool Form Scale) dipakai secara internasional oleh dokter dan panduan Rome IV untuk membedakan sembelit, BAB normal, dan diare secara objektif.",
    "readMinutes": 4,
    "sections": [
      {
        "heading": "1. Skala Tinja Bristol (Tipe 1 sampai 7)",
        "points": [
          "Tipe 1, Butiran keras terpisah seperti kacang (sulit keluar): Sembelit berat. Tinja terlalu lama berada di usus besar sehingga airnya terserap habis.",
          "Tipe 2, Berbentuk sosis tetapi menggumpal & berbenjol keras: Sembelit ringan-sedang. Perlu evaluasi serat, cairan, dan postur BAB.",
          "Tipe 3, Seperti sosis dengan retakan di permukaan: Normal & sehat.",
          "Tipe 4, Halus, lunak, seperti sosis atau ular: Kondisi paling ideal! Menandakan kecukupan serat, air, dan gerak usus seimbang.",
          "Tipe 5, Potongan lunak bertepi jelas (mudah keluar): Umumnya normal, kadang menandakan asupan serat agak kurang atau transit sedikit cepat.",
          "Tipe 6, Potongan lembut/bubur dengan tepi tidak beraturan: Diare ringan atau gerak usus terlalu cepat.",
          "Tipe 7, Cair sepenuhnya tanpa bagian padat: Diare berat! Usus hampir tidak sempat menyerap air, risiko dehidrasi tinggi."
        ]
      },
      {
        "heading": "2. Arti Klinis Perubahan Warna Feses",
        "summary": "Warna cokelat normal berasal dari empedu yang diolah bakteri usus. Waspadai perubahan warna menetap berikut:",
        "points": [
          "Cokelat muda hingga cokelat tua: NORMAL dan sehat.",
          "Hitam pekat, lengket, dan berbau tajam (Melena): TANDA BAHAYA PERDARAHAN SALURAN CERNA ATAS (lambung/kerongkongan), segera ke IGD! (Catatan: suplemen zat besi, arang aktif, atau bismut juga bisa menghitamkan feses sementara, tetapi bila tidak mengonsumsinya atau disertai lemas/pusing, wajib segera ke IGD).",
          "Merah segar (Hematokezia): Menandakan perdarahan saluran cerna bawah (wasir, luka anus, radang usus, atau polip). Bila darah banyak, menetes terus, atau disertai pusing/lemas → segera ke IGD; bila sedikit dan berulang → segera periksa ke dokter.",
          "Pucat, putih, atau abu-abu seperti dempul (Akolik): Menandakan kurangnya cairan empedu yang mencapai usus, perlu segera diperiksa dokter untuk mengevaluasi hati, empedu, atau pankreas.",
          "Hijau: Sering tidak berbahaya (banyak makan sayuran hijau/pewarna makanan, atau gerak usus cepat saat diare sehingga empedu belum berubah cokelat sempurna)."
        ]
      }
    ],
    "references": [
      "Lewis SJ & Heaton KW. Stool form scale as a useful guide to intestinal transit time (Scand J Gastroenterol, 1997).",
      "Mayo Clinic & NHS Patient Guide: Stool Color and Bristol Stool Chart."
    ]
  },
  {
    "code": "GUIDE_HYDRATION",
    "category": "NUTRITION",
    "badgeLabel": "Hidrasi & Nutrisi",
    "title": "Panduan Hidrasi & Mengenali Dehidrasi pada Dewasa dan Anak",
    "shortDescription": "Cara membedakan dehidrasi ringan vs berat pada dewasa dan anak, teknik rehidrasi oral yang benar saat diare/muntah, serta kesalahan umum yang harus dihindari.",
    "overview": "Saat diare atau muntah, tubuh tidak hanya kehilangan air tetapi juga natrium, kalium, dan bikarbonat yang menjaga fungsi jantung, otot, dan otak. Mengenali tanda dehidrasi sejak dini adalah kunci mencegah syok cairan, terutama pada balita dan lansia yang cadangan cairannya jauh lebih kecil.",
    "readMinutes": 4,
    "sections": [
      {
        "heading": "1. Tanda Dehidrasi pada Orang Dewasa",
        "points": [
          "Ringan-Sedang (segera tingkatkan cairan oral): rasa haus kuat, mulut dan lidah kering, sakit kepala ringan, badan terasa lelah, frekuensi BAK berkurang dan warna urine kuning pekat.",
          "Berat (DARURAT, wajib ke IGD untuk cairan infus): bingung/linglung, tidak sanggup berdiri karena pusing hebat/hampir pingsan, denyut nadi cepat dan lemah, tidak BAK > 8 jam, atau tidak mampu menelan cairan sama sekali."
        ]
      },
      {
        "heading": "2. Tanda Dehidrasi pada Bayi & Anak (Wajib Waspada Ekstra!)",
        "points": [
          "Ringan-Sedang: anak gelisah atau rewel, tampak sangat haus (minum dengan lahap), bibir/mulut kering, mata agak cekung, popok basah lebih sedikit dari biasa, cubitan kulit perut kembali agak lambat (1-2 detik).",
          "Berat (DARURAT, SEGERA ke IGD): anak tampak sangat lemas/mengantuk/sulit dibangunkan, menangis tanpa keluar air mata, mata sangat cekung, tidak mau/tidak bisa minum, popok kering > 6-8 jam, tangan/kaki terasa dingin, cubitan kulit kembali sangat lambat (> 2 detik)."
        ]
      },
      {
        "heading": "3. Teknik Rehidrasi Oral yang Benar (WHO / WGO)",
        "points": [
          "Gunakan larutan rehidrasi oral (Oralit) yang dilarutkan dengan air matang bersih PERSIS sesuai petunjuk kemasan, jangan terlalu kental dan jangan terlalu encer.",
          "Jika sedang mual atau baru muntah: tunggu 5-10 menit, lalu berikan 1 sendok teh/makan setiap 1-2 menit secara sabar daripada langsung minum segelas penuh yang memicu muntah ulang.",
          "Alternatif pendamping di rumah: kuah sup bening sedikit asin, air tajin, atau air kelapa muda segar; tetap prioritaskan Oralit bila BAB cair sering.",
          "Lanjutkan ASI tanpa jeda pada bayi dan mulai makanan lunak bergizi dalam 4-6 jam."
        ]
      },
      {
        "heading": "4. Minuman yang Sebaiknya Dihindari Saat Diare",
        "points": [
          "Minuman bersoda, jus buah kemasan tinggi gula, sirup, dan teh manis pekat (kadar gula tinggi memperparah diare osmotik).",
          "Kopi, teh berkafein tinggi, minuman berenergi, dan alkohol (bersifat diuretik/merangsang usus)."
        ]
      }
    ],
    "references": [
      "WHO: The Treatment of Diarrhoea, A manual for physicians and other senior health workers.",
      "WGO Global Guidelines: Acute Diarrhea in Adults and Children."
    ]
  },
  {
    "code": "GUIDE_FOOD_SAFETY",
    "category": "NUTRITION",
    "badgeLabel": "Keamanan Pangan WHO",
    "title": "5 Kunci Keamanan Pangan WHO untuk Mencegah Diare & Keracunan",
    "shortDescription": "Standar emas Organisasi Kesehatan Dunia (WHO) dalam mengolah, memasak, dan menyimpan makanan agar terhindar dari kuman penyebab gastroenteritis akut.",
    "overview": "Sebagian besar kasus diare akut dan keracunan makanan sebenarnya dapat dicegah dari dapur sendiri. Organisasi Kesehatan Dunia (WHO) merumuskan 'Five Keys to Safer Food' sebagai panduan praktis harian bagi seluruh keluarga.",
    "readMinutes": 3,
    "sections": [
      {
        "heading": "Kunci 1, Jaga Kebersihan (Keep Clean)",
        "points": [
          "Cuci tangan dengan sabun dan air mengalir sebelum menyentuh makanan, sesering mungkin saat memasak, dan wajib setelah dari toilet.",
          "Cuci dan sanitasi seluruh permukaan meja, pisau, dan talenan yang dipakai menyiapkan bahan pangan.",
          "Lindungi dapur dan makanan dari serangga (lalat, kecoa), tikus, serta hewan peliharaan."
        ]
      },
      {
        "heading": "Kunci 2, Pisahkan Makanan Mentah dan Matang (Separate Raw & Cooked)",
        "points": [
          "Pisahkan daging mentah, unggas, dan makanan laut (seafood) dari makanan siap santap saat berbelanja maupun di dalam kulkas.",
          "Gunakan pisau dan talenan terpisah untuk bahan mentah dan bahan matang agar tidak terjadi kontaminasi silang bakteri.",
          "Simpan makanan matang dalam wadah tertutup rapat di rak atas kulkas, sementara bahan mentah di rak bawah agar tetesannya tidak mencemari makanan lain."
        ]
      },
      {
        "heading": "Kunci 3, Masak Hingga Matang Sempurna (Cook Thoroughly)",
        "points": [
          "Masak daging, unggas, telur, dan seafood hingga matang merata (suhu inti ≥ 70 °C, bakteri berbahaya mati cepat pada suhu ini).",
          "Pastikan sup dan makanan berkuah benar-benar mendidih; pada daging/ayam pastikan cairan daging bening, bukan merah muda.",
          "Panaskan kembali makanan sisa hingga benar-benar panas mengepul merata sebelum disantap."
        ]
      },
      {
        "heading": "Kunci 4, Simpan Makanan pada Suhu Aman (Keep Food at Safe Temperatures)",
        "points": [
          "Bakteri berkembang biak sangat cepat di 'zona bahaya' suhu 5 °C - 60 °C.",
          "JANGAN biarkan makanan matang di suhu ruang lebih dari 2 jam (di cuaca panas tropis Indonesia, idealnya tidak lebih dari 1-2 jam).",
          "Segera simpan makanan mudah basi di lemari es (< 5 °C) dan jangan mencairkan makanan beku di suhu ruang terbuka (cairkan di rak kulkas)."
        ]
      },
      {
        "heading": "Kunci 5, Gunakan Air dan Bahan Baku yang Aman",
        "points": [
          "Gunakan air bersih matang atau air kemasan terpercaya untuk minum, membuat es batu, dan mencuci buah/sayur siap makan.",
          "Pilih produk susu/jus yang telah dipasteurisasi, cuci buah dan sayur di bawah air mengalir, serta selalu periksa tanggal kedaluwarsa."
        ]
      }
    ],
    "references": [
      "World Health Organization (WHO): Five Keys to Safer Food Manual."
    ]
  },
  {
    "code": "GUIDE_ALLERGY",
    "category": "NUTRITION",
    "badgeLabel": "Alergi & Intoleransi",
    "title": "Alergi Makanan vs Intoleransi Makanan (Laktosa) & Tanda Anafilaksis",
    "shortDescription": "Pahami perbedaan penting antara alergi makanan yang melibatkan sistem imun (bisa fatal) dan intoleransi pencernaan, plus panduan mencatat Food Diary yang aman.",
    "overview": "Kram perut, mual, atau diare setelah mengonsumsi makanan tertentu sering disamaratakan sebagai 'alergi'. Padahal menurut NIAID dan NHS, membedakan alergi makanan sejati dengan intoleransi makanan sangat penting bagi keselamatan nyawa.",
    "readMinutes": 4,
    "sections": [
      {
        "heading": "1. Perbedaan Mendasar: Alergi vs Intoleransi",
        "points": [
          "Mekanisme: Alergi makanan melibatkan SISTEM IMUN (reaksi antibodi IgE terhadap protein makanan); Intoleransi melibatkan SISTEM PENCERNAAN (misalnya kurang enzim laktase untuk mencerna gula susu/laktosa).",
          "Ambang pemicu: Alergi bisa terpicu oleh jumlah mikroskopis (bahkan remahan atau kontaminasi alat masak); Intoleransi umumnya bergantung pada porsi (porsi kecil kadang masih bisa ditoleransi).",
          "Kecepatan muncul: Alergi muncul cepat dalam hitungan detik hingga 2 jam; Intoleransi sering muncul lebih lambat (beberapa jam setelah makan).",
          "Risiko fatal: Alergi BERISIKO memicu anafilaksis yang mengancam jiwa; Intoleransi menimbulkan rasa tidak nyaman (kembung, begah, diare) tetapi TIDAK mengancam nyawa.",
          "Pemicu tersering alergi: kacang tanah, kacang pohon, udang/kerang/seafood, ikan, susu sapi, telur, kedelai, dan gandum."
        ]
      },
      {
        "heading": "2. Mengenali Tanda Bahaya Anafilaksis (G23, Wajib ke IGD!)",
        "summary": "Reaksi alergi berat melibatkan ≥ 2 sistem tubuh dan berkembang cepat:",
        "points": [
          "Kulit/mukosa: biduran menyebar luas, gatal hebat, wajah memerah, atau bengkak pada bibir, lidah, atau kelopak mata.",
          "Pernapasan: sesak napas, napas berbunyi mengi, batuk terus-menerus, tenggorokan terasa tercekik, atau suara menjadi serak.",
          "Sirkulasi: pusing hebat, lemas mendadak seperti mau pingsan, kulit pucat dingin, atau penurunan kesadaran.",
          "Pencernaan: kram perut berat dan muntah berulang tepat setelah makan."
        ]
      },
      {
        "heading": "3. Cara Aman Mencatat Buku Harian Makanan (Food Diary)",
        "points": [
          "Catat setiap makanan/minuman yang dikonsumsi (termasuk bumbu, minyak, saus, dan merek kemasan), jam makan, serta jam muncul dan jenis keluhan yang dialami.",
          "Selalu baca label informasi alergen pada makanan kemasan dan tanyakan bahan masakan saat makan di luar.",
          "Catat riwayat alergi yang sudah dipastikan dokter pada menu Profil Screna agar otomatis masuk ke ringkasan dokter/IGD.",
          "PENTING (NHS/NIAID): Jangan memotong seluruh kelompok makanan penting secara ekstrem (misalnya melarang semua susu/gandum pada anak) tanpa pemeriksaan dokter atau ahli gizi karena berisiko kekurangan nutrisi!"
        ]
      }
    ],
    "references": [
      "NIAID / NIH Guidelines for the Diagnosis and Management of Food Allergy.",
      "NHS UK: Food Allergy vs Food Intolerance & Anaphylaxis Recognition."
    ]
  },
  {
    "code": "GUIDE_SELF_MEDICATION",
    "category": "SAFETY",
    "badgeLabel": "Keselamatan Pasien",
    "title": "Bahaya Swamedikasi Sembarangan pada Keluhan Pencernaan",
    "shortDescription": "Mengapa rutin minum antinyeri NSAID, antibiotik tanpa resep, pencahar harian, atau obat penahan sakit saat curiga usus buntu bisa berakibat fatal.",
    "overview": "Screna tidak merekomendasikan obat atau dosis, tetapi edukasi mengenai risiko penggunaan obat bebas/sisa tanpa arahan tenaga medis (swamedikasi berisiko) sangat penting untuk mencegah komplikasi saluran cerna yang serius.",
    "readMinutes": 4,
    "sections": [
      {
        "heading": "1. Obat Antinyeri NSAID & Risiko Tukak / Perdarahan Lambung",
        "points": [
          "NSAID (seperti ibuprofen, asam mefenamat, diklofenak, naproksen, aspirin) bekerja menghambat prostaglandin, zat yang justru melindungi dinding lambung dari asam.",
          "Pemakaian rutin, dosis tinggi, atau berbarengan dengan alkohol/jamu pegal linu dapat mengikis mukosa lambung secara diam-diam hingga menyebabkan tukak (luka dalam) dan perdarahan lambung (muntah darah / BAB hitam).",
          "Periksa label obat flu/sakit kepala kombinasi karena sering mengandung NSAID tersembunyi."
        ]
      },
      {
        "heading": "2. Antibiotik Tanpa Resep & Diare C. difficile",
        "points": [
          "Antibiotik HANYA bekerja pada infeksi bakteri tertentu, tidak berguna untuk infeksi virus (seperti flu atau mayoritas diare akut).",
          "Meminum antibiotik sisa atau tanpa resep membasmi bakteri baik usus sehingga bakteri berbahaya Clostridioides difficile dapat berkembang biak dan memicu diare berat berkepanjangan hingga radang usus besar.",
          "Penggunaan sembarangan juga memicu resistensi antibiotik sehingga infeksi di masa depan jauh lebih sulit disembuhkan."
        ]
      },
      {
        "heading": "3. Pencahar Stimulan Jangka Panjang & Ketergantungan Usus",
        "points": [
          "Menggunakan obat pencahar perangsang otot usus terus-menerus tanpa mencari akar penyebab sembelit dapat melemahkan gerak alami usus besar.",
          "Bila konstipasi bertahan > 3 minggu atau muncul pada usia ≥ 50 tahun, wajib diperiksa dokter, bukan ditutupi dengan pencahar harian."
        ]
      },
      {
        "heading": "4. Antinyeri & Penghenti Diare di Saat yang Salah",
        "points": [
          "Minum pereda nyeri sebelum diperiksa dokter saat nyeri perut kanan bawah dapat menyamarkan tanda klinis radang usus buntu dan menunda operasi darurat.",
          "Minum obat penghenti diare saat tinja berdarah atau demam tinggi dapat menahan kuman/toksin tetap berada di dalam usus dan memperburuk infeksi."
        ]
      }
    ],
    "references": [
      "ACG Clinical Guidelines: Prevention of NSAID-Related Ulcer Complications & Acute Diarrheal Infections.",
      "WHO Antimicrobial Resistance & Safe Self-Care Education."
    ]
  },
  {
    "code": "GUIDE_DOCTOR_PREP",
    "category": "PRACTICAL",
    "badgeLabel": "Persiapan Medis",
    "title": "Persiapan Sebelum Konsultasi Dokter atau Menuju IGD",
    "shortDescription": "Daftar informasi penting yang sebaiknya Anda siapkan agar pemeriksaan dokter/IGD jauh lebih cepat dan akurat, plus cara memanfaatkan Ringkasan PDF Screna.",
    "overview": "Ketika nyeri perut atau keluhan pencernaan membuat Anda lemas atau cemas, mudah sekali lupa menyampaikan detail penting saat ditanya dokter. Menyiapkan informasi terstruktur sejak awal membantu tenaga medis mengambil keputusan lebih cepat dan tepat.",
    "readMinutes": 3,
    "sections": [
      {
        "heading": "1. Catat 6 Informasi Inti Keluhan Anda",
        "points": [
          "Kapan mulai & polanya: mulai hari/jam berapa, terus-menerus atau hilang timbul, makin berat atau membaik?",
          "Lokasi & perpindahan: tunjuk area paling nyeri dan apakah nyerinya berpindah (mis. dari pusar ke kanan bawah) atau menjalar (ke dada/punggung).",
          "Gejala penyerta: frekuensi BAB cair/keras, ada tidaknya demam (sertakan hasil ukur termometer bila ada), mual/muntah, atau perubahan warna tinja/muntahan.",
          "Makanan & aktivitas 3 hari terakhir: makanan mencurigakan, apakah orang lain di rumah ikut sakit, atau baru bepergian.",
          "Daftar obat & suplemen: semua obat rutin, obat antinyeri (NSAID), jamu, atau antibiotik yang diminum dalam 3 bulan terakhir.",
          "Riwayat kesehatan & alergi: riwayat alergi makanan/obat, penyakit kronis, atau kemungkinan kehamilan (hari pertama haid terakhir bagi perempuan)."
        ]
      },
      {
        "heading": "2. Tambahan Wajib Bila Menuju IGD",
        "points": [
          "Catat JAM TERAKHIR MAKAN DAN MINUM, informasi vital bila dokter perlu tindakan medis atau anestesi segera.",
          "Bawa identitas diri, kartu jaminan kesehatan/BPJS, dan nomor kontak darurat keluarga.",
          "Tunjukkan Ringkasan Cepat PDF hasil skrining Screna kepada perawat/dokter triase IGD."
        ]
      },
      {
        "heading": "3. Manfaatkan Fitur Berbagi Aman di Screna",
        "points": [
          "Untuk konsultasi dokter (T2): gunakan fitur 'Bagikan ke Dokter' dari halaman hasil atau Riwayat, Anda bebas memilih cakupan data dan masa berlaku akses (1, 3, atau 7 hari), serta bisa mencabut akses kapan saja (UU PDP).",
          "Saat offline atau di IGD: gunakan tombol 'Unduh PDF' yang bekerja 100% lokal tanpa internet."
        ]
      }
    ],
    "references": [
      "NHS UK: Preparing for a GP / A&E Visit; Kemenkes RI: Panduan Komunikasi Pasien di Faskes."
    ]
  },
  {
    "code": "GUIDE_GERD_MEAL_SLEEP",
    "category": "NUTRITION",
    "badgeLabel": "Pola Makan & Tidur",
    "title": "Panduan Pola Makan, Tidur, dan Puasa Aman bagi Penderita GERD & Maag",
    "shortDescription": "Strategi jam makan, daftar pilihan makanan ramah lambung vs pemicu tinggi, cara meninggikan kepala kasur dengan benar, serta panduan sahur & berbuka puasa yang aman.",
    "overview": "Pada GERD dan maag/dispepsia, kapan dan bagaimana Anda makan serta posisi tubuh setelah makan sama pentingnya dengan jenis makanan itu sendiri. Pengaturan yang tepat menurunkan paparan asam ke kerongkongan secara nyata tanpa obat tambahan.",
    "readMinutes": 5,
    "sections": [
      {
        "heading": "1. Menu Ramah Lambung vs Pemicu Utama",
        "points": [
          "Umumnya lebih ramah lambung: nasi tim/bubur, oatmeal, kentang rebus/kukus, pisang matang, pepaya, melon, wortel/labu kukus, tahu/tempe kukus, dada ayam tanpa kulit, ikan kukus/panggang rendah minyak, dan air putih hangat.",
          "Pemicu tersering yang perlu dibatasi: gorengan & makanan berlemak tinggi (memperlambat pengosongan lambung), santan kental, sambal/pedas berlebih, buah sangat asam (jeruk/tomat pekat), cokelat, daun mint berlebih, kopi pekat, minuman bersoda, dan alkohol.",
          "Ingat: pemicu bersifat individual, catat makanan yang benar-benar memicu keluhan Anda daripada memantang seluruh makanan bergizi tanpa alasan."
        ]
      },
      {
        "heading": "2. Aturan Emas Tidur & Postur Setelah Makan (ACG 2022)",
        "points": [
          "Tunggu minimal 2-3 jam setelah makan sebelum berbaring atau tidur agar 'kantong asam' (postprandial acid pocket) sudah turun.",
          "Tidur miring ke sisi KIRI (left lateral decubitus) untuk mengurangi refluks malam hari; hindari tidur miring kanan bila dada sering panas di malam hari.",
          "Tinggikan kepala tempat tidur 15-20 cm dengan ganjal kaki ranjang bagian kepala atau bantal miring (wedge pillow) yang menopang dari punggung atas, jangan hanya menumpuk bantal biasa.",
          "Hindari olahraga berat yang menekan perut (sit-up, angkat beban berat) dalam 1-2 jam setelah makan; jalan santai 10-15 menit justru membantu pengosongan lambung."
        ]
      },
      {
        "heading": "3. Panduan Aman Berpuasa (Sahur & Berbuka) untuk GERD / Maag Ringan",
        "summary": "Bagi penderita GERD/dispepsia ringan-terkontrol yang diizinkan dokter berpuasa:",
        "points": [
          "Jangan pernah melewatkan sahur: pilih karbohidrat kompleks + protein rendah lemak (oatmeal, nasi merah/putih, telur rebus, ikan/ayam kukus, sayur bening) agar kenyang lebih stabil.",
          "JANGAN langsung tidur setelah sahur! Tunggu 2-3 jam atau duduk bersandar tegak bila sangat mengantuk.",
          "Berbuka secara bertahap (hindari 'balas dendam' makan porsi raksasa): awali dengan air putih suhu ruang dan makanan ringan lembut (2-3 butir kurma atau sup bening), beri jeda shalat, baru santap makan utama porsi sedang.",
          "Cukupi minum secara merata antara waktu berbuka hingga sahur (hindari meneguk 1 liter air sekaligus saat makan karena meregangkan lambung).",
          "Segera batalkan puasa dan periksa ke dokter/IGD bila muncul nyeri dada hebat, muntah berulang, nyeri ulu hati tak tertahankan, muntah darah, atau BAB hitam."
        ]
      }
    ],
    "references": [
      "Katz PO, et al. ACG Clinical Guideline for GERD (Am J Gastroenterol, 2022).",
      "PB PEGI & Panduan Klinis Puasa Ramadan pada Pasien Penyakit Saluran Cerna."
    ]
  },
  {
    "code": "GUIDE_STRESS_GUT",
    "category": "PRACTICAL",
    "badgeLabel": "Otak & Pencernaan",
    "title": "Hubungan Stres, Kecemasan, dan Sakit Perut (Gut-Brain Axis) + Latihan Napas Diafragma",
    "shortDescription": "Mengapa stres langsung memicu perih ulu hati, mual, begah, atau mulas, dan bagaimana latihan napas diafragma terbukti secara klinis membantu meredakan GERD & dispepsia.",
    "overview": "Saluran cerna memiliki ratusan juta sel saraf yang terhubung langsung ke otak melalui saraf vagus (sumbu otak-usus / gut-brain axis). Saat Anda stres, cemas, atau kurang tidur, sistem saraf simpatis ('fight-or-flight') aktif: aliran darah ke lambung berkurang, gerak usus melambat atau melonjak tidak teratur, dan saraf perut menjadi jauh lebih peka terhadap rasa nyeri maupun asam.",
    "readMinutes": 4,
    "sections": [
      {
        "heading": "1. Dampak Stres pada Saluran Cerna",
        "points": [
          "Meningkatkan kepekaan nyeri lambung dan usus (visceral hypersensitivity) sehingga jumlah asam atau gas normal pun terasa sangat perih/begah.",
          "Memperlambat pengosongan lambung pada sebagian orang (memicu cepat kenyang, mual, dan heartburn), atau mempercepat gerak usus besar (memicu mulas/diare saat cemas).",
          "Memicu kebiasaan buruk tidak sadar: makan terburu-buru, telat makan, terlalu banyak kopi, begadang, atau merokok."
        ]
      },
      {
        "heading": "2. Latihan Napas Diafragma (Terbukti Uji Klinis untuk GERD & Dispepsia!)",
        "summary": "Berbagai uji acak terkontrol (RCT) menunjukkan latihan napas diafragma 15-20 menit/hari secara rutin memperkuat otot diafragma penjepit sfingter esofagus sekaligus mengaktifkan saraf vagus (mode tenang 'rest-and-digest'):",
        "points": [
          "Duduk tegak santai atau berbaring telentang dengan lutut ditekuk (lakukan saat perut tidak terlalu penuh).",
          "Letakkan satu tangan di dada atas dan tangan lain di perut tepat di bawah tulang rusuk.",
          "Tarik napas perlahan lewat hidung selama 4 detik hingga tangan di PERUT mengembang naik (usahakan tangan di dada tetap tenang).",
          "Hembuskan napas perlahan lewat mulut yang sedikit mengerucut selama 6 detik sambil merasakan perut mengempis lembut.",
          "Ulangi 10-15 menit setiap hari (terutama menjelang tidur atau saat keluhan mulai terasa tegang)."
        ]
      },
      {
        "heading": "3. Kebiasaan Penjaga Sumbu Otak-Usus",
        "points": [
          "Tidur cukup 7-8 jam dengan jam tidur konsisten, kurang tidur meningkatkan hormon stres kortisol dan memperberat refluks keesokan harinya.",
          "Aktivitas fisik intensitas ringan-sedang (jalan kaki 20-30 menit, yoga ringan, peregangan) menurunkan ketegangan saraf dan melancarkan gerak usus.",
          "Makan dengan tenang (mindful eating): duduk santai, kunyah perlahan, dan hindari makan sambil bekerja penuh tekanan atau menatap layar penuh emosi."
        ]
      }
    ],
    "references": [
      "Qiu K, et al. Efficacy of Diaphragmatic Breathing in GERD: Systematic Review & Meta-analysis (Clin Gastroenterol / PubMed).",
      "Rome IV Foundation: Disorders of Gut-Brain Interaction (DGBIs)."
    ]
  },
  {
    "code": "GUIDE_FIBER_GUIDE",
    "category": "NUTRITION",
    "badgeLabel": "Panduan Serat",
    "title": "Panduan Lengkap Serat Harian (20-30 g/hari) dengan Bahan Makanan Lokal",
    "shortDescription": "Perbedaan serat larut vs tak larut, daftar takaran praktis makanan sehari-hari di Indonesia untuk mencapai target serat tanpa kembung, dan aturan wajib air putih.",
    "overview": "Rata-rata asupan serat masyarakat perkotaan hanya 8-12 gram per hari, jauh di bawah rekomendasi klinis AGA/ACG dan Kemenkes RI sebesar 20-30 gram per hari. Memahami jenis serat dan cara menaikkannya secara bertahap adalah cara paling efektif mencegah dan mengatasi sembelit ringan.",
    "readMinutes": 4,
    "sections": [
      {
        "heading": "1. Dua Jenis Serat yang Sama Pentingnya",
        "points": [
          "Serat Larut (Soluble Fiber, pelunak tinja): larut dalam air membentuk gel lembut yang menjaga tinja tetap lunak dan mudah keluar. Contoh: oatmeal, biji chia, pepaya, alpukat, apel/pir dengan kulit, pisang, kacang hijau, kacang merah, dan agar-agar/rumput laut.",
          "Serat Tak Larut (Insoluble Fiber, penambah volume & pendorong gerak usus): menambah massa tinja sehingga mempercepat perjalanan di usus besar. Contoh: bayam, kangkung, brokoli, buncis, wortel, jagung, beras merah, dan roti gandum utuh."
        ]
      },
      {
        "heading": "2. Perkiraan Kandungan Serat Makanan Lokal Sehari-hari",
        "points": [
          "1 mangkuk oatmeal matang (±40 g kering): ±4 gram serat.",
          "1 porsi nasi merah (150 g): ±3 gram serat (vs nasi putih hanya ±0,6 gram).",
          "1 potong besar pepaya (±150 g) atau 1 buah pir/apel sedang dengan kulit: ±3-4 gram serat.",
          "1/2 buah alpukat sedang (±100 g): ±6-7 gram serat!",
          "1 mangkuk sayuran matang (bayam, brokoli, kangkung, buncis, capcay): ±3-4 gram serat.",
          "1 potong tempe ukuran sedang (±100 g) atau 1 mangkuk bubur kacang hijau tanpa santan pekat: ±5-7 gram serat."
        ]
      },
      {
        "heading": "3. Tiga Aturan Agar Serat Bekerja Efektif & Tidak Bikin Kembung",
        "points": [
          "Naikkan secara BERTAHAP (+3 sampai +5 gram setiap beberapa hari) selama 2-3 minggu agar bakteri baik usus sempat beradaptasi.",
          "WAJIB minum air putih minimal 1,5-2 liter per hari (sekitar 8 gelas, kecuali ada batasan cairan medis): serat tanpa air bekerja seperti spons kering yang malah menyumbat usus.",
          "Kombinasikan dengan gerak fisik 20-30 menit/hari dan posisi jongkok/bangku penyangga kaki saat BAB."
        ]
      }
    ],
    "references": [
      "AGA-ACG Clinical Practice Guideline: Chronic Idiopathic Constipation (2023).",
      "Kemenkes RI: Pedoman Gizi Seimbang & Tabel Komposisi Pangan Indonesia."
    ]
  },
  {
    "code": "GUIDE_PREGNANCY_GI",
    "category": "SAFETY",
    "badgeLabel": "Ibu Hamil",
    "title": "Keluhan Pencernaan pada Ibu Hamil: Wajar vs Tanda Bahaya",
    "shortDescription": "Mengapa heartburn dan sembelit sangat umum saat hamil, langkah non-obat yang aman, perubahan posisi usus buntu saat hamil, serta tanda bahaya obstetri yang wajib ke IGD.",
    "overview": "Selama kehamilan, hormon progesteron melemaskan otot polos tubuh, termasuk katup kerongkongan dan otot usus, sementara rahim yang membesar mendorong lambung ke atas. Itulah sebabnya heartburn (GERD) dan sembelit sangat sering dialami ibu hamil. Namun ibu hamil juga masuk kelompok rentan (F02) yang membutuhkan kewaspadaan ekstra terhadap dehidrasi dan kegawatan kandungan.",
    "readMinutes": 4,
    "sections": [
      {
        "heading": "1. Perawatan Non-Obat yang Aman untuk Heartburn & Sembelit Saat Hamil (ACOG / NHS)",
        "points": [
          "Untuk heartburn/GERD: makan porsi kecil 5-6 kali sehari, tunggu 3 jam sebelum tidur, tidur miring kiri dengan bantal penyangga meninggikan dada/kepala 15-20 cm, kenakan pakaian longgar di area perut, hindari makanan berlemak/pedas/kafein/soda.",
          "Untuk sembelit: minum 8-10 gelas air (±2 liter/hari), tingkatkan serat dari buah/sayur/kacang/gandum utuh secara bertahap, gunakan bangku kecil penyangga kaki saat BAB, dan tetap berjalan kaki/olahraga ringan sesuai izin dokter kandungan/bidan.",
          "Jangan pernah minum obat bebas, pencahar, antinyeri NSAID, atau jamu tanpa berkonsultasi terlebih dahulu dengan dokter kandungan atau bidan!"
        ]
      },
      {
        "heading": "2. Perhatian Khusus: Diare & Muntah Berat pada Kehamilan",
        "points": [
          "Dehidrasi pada ibu hamil dapat memengaruhi aliran darah ke janin dan memicu kontraksi dini. Mulai rehidrasi oral (air matang/Oralit) sejak awal dan segera konsultasi ke dokter/bidan bila diare atau muntah tidak berhenti.",
          "Bila muntah sangat berat hingga tidak bisa makan/minum sama sekali, urine sangat sedikit, atau berat badan turun (curiga hiperemesis gravidarum) → segera periksa ke fasilitas kesehatan."
        ]
      },
      {
        "heading": "3. Tanda Bahaya Wajib SEGERA ke IGD (G22 & Kegawatan Kehamilan)",
        "summary": "Jangan pernah menganggap nyeri perut hebat saat hamil sebagai 'maag biasa' atau 'kram normal':",
        "points": [
          "Kehamilan awal (trimester 1): nyeri perut bawah hebat (terutama satu sisi) disertai telat haid/tes positif, flek atau perdarahan jalan lahir, nyeri ujung bahu, atau pusing mau pingsan → WASPADA KEHAMILAN EKTOPIK, SEGERA ke IGD!",
          "Kehamilan lanjut (trimester 2-3): nyeri ulu hati atau perut kanan atas yang hebat menetap disertai sakit kepala berat, pandangan kabur, atau bengkak mendadak → bisa merupakan tanda preeklamsia berat, SEGERA ke IGD!",
          "Waspada Apendisitis saat hamil: seiring rahim membesar, usus buntu terdorong NAIK ke sisi kanan tengah atau kanan atas perut, nyeri kanan yang menetap disertai demam dan mual tetap harus segera diperiksa di IGD."
        ]
      }
    ],
    "references": [
      "ACOG Practice Bulletin & Patient FAQ: Gastrointestinal Discomforts & Warning Signs in Pregnancy.",
      "NHS UK: Indigestion, Heartburn, Constipation & Ectopic Pregnancy Guidance."
    ]
  },
  {
    "code": "GUIDE_CHILDREN_GI",
    "category": "SAFETY",
    "badgeLabel": "Balita & Anak",
    "title": "Menangani Diare, Muntah, dan Nyeri Perut pada Balita & Anak",
    "shortDescription": "Panduan orang tua mengenali dehidrasi anak sejak dini, langkah aman di rumah (ASI, Oralit, nutrisi), gejala usus buntu yang sering samar pada anak, dan kapan wajib ke IGD.",
    "overview": "Balita (< 5 tahun) memiliki cadangan cairan tubuh jauh lebih kecil dibandingkan orang dewasa sehingga diare dan muntah dapat memicu dehidrasi berat dalam hitungan jam. Selain itu, anak kecil sering belum mampu menggambarkan lokasi nyeri perutnya dengan jelas, sehingga pengamatan orang tua sangat menentukan.",
    "readMinutes": 4,
    "sections": [
      {
        "heading": "1. Langkah Aman Pertama di Rumah Saat Anak Diare / Muntah (WHO / IDAI)",
        "points": [
          "Berikan cairan lebih banyak SEGERA: teruskan ASI sesering mungkin pada bayi; berikan larutan Oralit sesuai petunjuk kemasan sedikit demi sedikit menggunakan sendok (1 sendok teh tiap 1-2 menit bila anak mual/muntah).",
          "JANGAN hentikan makan anak! Tetap berikan MPASI atau makanan lunak bergizi dalam porsi kecil tetapi sering (bubur, nasi tim, pisang, sup) agar dinding usus cepat pulih dan berat badan tidak merosot.",
          "JANGAN berikan obat penghenti diare dewasa, antibiotik sisa, minuman bersoda, atau jus manis kemasan pada anak!",
          "Konsultasikan ke dokter/puskesmas untuk evaluasi lanjutan (balita < 5 tahun selalu masuk kelompok rentan F02 sehingga disarankan mendapat penilaian medis)."
        ]
      },
      {
        "heading": "2. Tanda Dehidrasi & Bahaya pada Anak, SEGERA ke IGD!",
        "points": [
          "Anak tampak sangat lemas, lunglai, mengantuk terus, atau sulit dibangunkan (letargi).",
          "Menangis tanpa keluar air mata, mata tampak sangat cekung, atau ubun-ubun (pada bayi) tampak cekung.",
          "Popok tetap kering > 6-8 jam atau anak tidak buang air kecil sama sekali.",
          "Tidak mau atau tidak mampu minum sama sekali, atau muntah hijau kekuningan (empedu) / muntah darah.",
          "Tinja berdarah/berlendir banyak, demam tinggi (≥ 38,5 °C), kejang, atau tangan dan kaki teraba dingin pucat."
        ]
      },
      {
        "heading": "3. Waspada Nyeri Perut & Usus Buntu pada Anak",
        "points": [
          "Pada anak kecil, radang usus buntu sering tampil tidak khas: anak rewel, menolak makan, meringkuk memeluk perut, tidak mau melompat/berjalan karena perut sakit, kadang disertai demam dan sedikit diare.",
          "Bila anak mengalami nyeri perut yang terus memburuk, terutama saat berjalan atau disentuh di sisi kanan bawah, SEGERA bawa ke IGD, jangan berikan obat pereda nyeri atau pencahar terlebih dahulu."
        ]
      }
    ],
    "references": [
      "WHO & UNICEF: Clinical Management of Acute Diarrhoea in Children.",
      "NHS UK & IDAI: Panduan Orang Tua Mengenali Dehidrasi & Nyeri Perut Akut Anak."
    ]
  },
  {
    "code": "GUIDE_ELDERLY_GI",
    "category": "SAFETY",
    "badgeLabel": "Lansia (≥ 60 Thn)",
    "title": "Kesehatan Pencernaan pada Lansia (≥ 60 Tahun): Mengapa Lebih Rentan?",
    "shortDescription": "Mengapa infeksi perut dan radang usus buntu pada lansia sering bergejala samar, risiko dehidrasi cepat, pengaruh banyak obat (polifarmasi), dan tanda wajib periksa dokter.",
    "overview": "Seiring bertambahnya usia (≥ 60 tahun), respon nyeri, demam, dan rasa haus tubuh melemah secara alami. Akibatnya, masalah pencernaan serius pada lansia sering kali tampak 'ringan' di awal padahal peradangannya sudah berat, itulah alasan usia ≥ 60 tahun otomatis menjadi kelompok rentan (F02) di Screna.",
    "readMinutes": 4,
    "sections": [
      {
        "heading": "1. Gejala Penyakit Serius pada Lansia Sering Tidak Khas (Atypical)",
        "points": [
          "Radang usus buntu atau infeksi perut berat pada lansia bisa muncul TANPA demam tinggi dan TANPA nyeri kanan bawah yang tajam, kadang hanya berupa perut kembung, sembelit mendadak, nafsu makan hilang, sangat lemas, atau mendadak linglung/bingung (delirium).",
          "Jangan menunggu nyeri menjadi hebat atau demam tinggi baru membawa lansia ke dokter/IGD."
        ]
      },
      {
        "heading": "2. Risiko Dehidrasi Cepat & Rasa Haus yang Menurun",
        "points": [
          "Lansia sering tidak merasa haus meski tubuh sudah kekurangan cairan, apalagi bila sedang mengonsumsi obat tekanan darah/diuretik.",
          "Saat diare atau muntah, dehidrasi pada lansia dapat cepat memicu penurunan fungsi ginjal dan pusing jatuh, pantau frekuensi buang air kecil dan kesadaran secara ketat, serta segera konsultasikan ke dokter."
        ]
      },
      {
        "heading": "3. Pengaruh Banyak Obat (Polifarmasi) & Tanda Waspada Usia Lanjut",
        "points": [
          "Obat antinyeri sendi (NSAID) rutin meningkatkan risiko tukak dan perdarahan lambung diam-diam pada lansia; suplemen zat besi/kalsium dan beberapa obat rutin sering memicu sembelit.",
          "Selalu bawa daftar lengkap seluruh obat & suplemen saat periksa ke dokter, jangan menghentikan obat rutin penyakit kronis sendiri tanpa instruksi dokter.",
          "Menurut ACG & NICE: keluhan maag/dispepsia baru atau perubahan pola BAB mendadak yang pertama kali muncul pada usia ≥ 50-60 tahun wajib dievaluasi oleh dokter untuk menyingkirkan penyebab organik serius."
        ]
      }
    ],
    "references": [
      "ACG Dyspepsia & Constipation Guidelines; Geriatric Acute Abdomen Clinical Review (CME Geriatric Medicine)."
    ]
  },
  {
    "code": "GUIDE_HAND_HYGIENE",
    "category": "PRACTICAL",
    "badgeLabel": "Higiene WHO",
    "title": "Cuci Tangan 6 Langkah WHO & Cara Mencegah Penularan Diare di Rumah",
    "shortDescription": "Panduan 6 langkah cuci tangan pakai sabun (40-60 detik), cara merebus air minum darurat yang benar, dan langkah disinfeksi rumah saat ada anggota keluarga yang sedang diare.",
    "overview": "Kuman penyebab diare dan muntaber (seperti Rotavirus, Norovirus, E. coli) menyebar sangat mudah lewat jalur fekal-oral, dari tangan, pegangan pintu, toilet, hingga makanan. Memutus rantai penularan di rumah jauh lebih mudah daripada mengobati seluruh anggota keluarga.",
    "readMinutes": 3,
    "sections": [
      {
        "heading": "1. Enam Langkah Cuci Tangan Pakai Sabun (CTPS, 40-60 Detik, WHO)",
        "summary": "Basahi tangan dengan air mengalir, tuang sabun secukupnya, lalu gosok seluruh permukaan tangan:",
        "points": [
          "Langkah 1: Gosok kedua telapak tangan saling bertemu.",
          "Langkah 2: Gosok punggung tangan dan sela jari tangan kiri dengan telapak kanan, lalu sebaliknya.",
          "Langkah 3: Gosok kedua telapak tangan dan sela-sela jari yang saling terkait.",
          "Langkah 4: Gosok punggung jari-jari dengan posisi saling mengunci.",
          "Langkah 5: Gosok ibu jari kiri secara memutar dalam genggaman tangan kanan, lalu sebaliknya.",
          "Langkah 6: Gosok ujung jari dan kuku secara memutar di telapak tangan berlawanan, bilas bersih dengan air mengalir, lalu keringkan dengan handuk bersih atau tisu."
        ]
      },
      {
        "heading": "2. Lima Momen Wajib Cuci Tangan di Rumah",
        "points": [
          "Setelah menggunakan toilet atau membersihkan BAB/mengganti popok anak.",
          "Sebelum menyiapkan, mengolah, menyajikan, dan menyantap makanan.",
          "Sebelum dan sesudah merawat anggota keluarga yang sedang diare atau muntah.",
          "Setelah memegang sampah, bahan daging/ikan mentah, atau membersihkan kotoran hewan.",
          "Setelah pulang dari tempat umum dan sebelum menyuapi anak."
        ]
      },
      {
        "heading": "3. Mencegah Penularan Serumah & Merebus Air Aman",
        "points": [
          "Bila ada anggota keluarga diare: bersihkan permukaan sering disentuh (gagang pintu, tombol siram toilet, kran, meja) dengan cairan disinfektan rumah tangga, dan cuci seprai/handuk/alat makan penderita secara terpisah dengan sabun/air panas.",
          "Merebus air minum yang aman (WHO): bila air keruh, endapkan/saring lebih dulu; didihkan hingga bergelembung kuat merata (rolling boil minimal 1 menit), dinginkan dalam wadah bersih bertutup rapat, dan ambil air tanpa menyentuh langsung dengan tangan."
        ]
      }
    ],
    "references": [
      "World Health Organization (WHO): Hand Hygiene Guidelines & Safe Household Water Treatment.",
      "CDC & Kemenkes RI: Gerakan Cuci Tangan Pakai Sabun (CTPS)."
    ]
  }
];
