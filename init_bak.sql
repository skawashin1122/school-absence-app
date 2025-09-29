-- ENUM型（列挙型）の定義
CREATE TYPE absence_type_enum AS ENUM ('absence', 'late');
CREATE TYPE reason_category_enum AS ENUM ('sick', 'family_matter', 'other');
CREATE TYPE status_enum AS ENUM ('pending', 'approved', 'rejected');

-- 学校情報テーブル
CREATE TABLE schools (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    address TEXT,
    phone_number VARCHAR(20),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 教員テーブル
CREATE TABLE teachers (
    id SERIAL PRIMARY KEY,
    school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    is_admin BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 学年・クラステーブル
CREATE TABLE classes (
    id SERIAL PRIMARY KEY,
    school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    grade INTEGER NOT NULL,
    class_name VARCHAR(100) NOT NULL,
    academic_year INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(school_id, grade, class_name, academic_year)
);

-- 教員とクラスの関連付けテーブル（多対多）
CREATE TABLE teacher_class_associations (
    teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
    class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    PRIMARY KEY (teacher_id, class_id)
);

-- 保護者テーブル
CREATE TABLE parents (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    phone_number VARCHAR(20),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 生徒テーブル
CREATE TABLE students (
    id SERIAL PRIMARY KEY,
    class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
    student_number VARCHAR(50),
    name VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 生徒と保護者の関連付けテーブル（多対多）
CREATE TABLE student_parent_associations (
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    parent_id INTEGER NOT NULL REFERENCES parents(id) ON DELETE CASCADE,
    PRIMARY KEY (student_id, parent_id)
);

-- 欠席・遅刻記録テーブル
CREATE TABLE absence_records (
    id SERIAL PRIMARY KEY,
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    reported_by_parent_id INTEGER NOT NULL REFERENCES parents(id) ON DELETE CASCADE,
    absence_type absence_type_enum NOT NULL,
    absence_date DATE NOT NULL,
    reason_category reason_category_enum NOT NULL,
    reason_detail TEXT,
    status status_enum NOT NULL DEFAULT 'pending',
    approved_by_teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL,
    reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- トリガー関数とトリガーの設定
CREATE OR REPLACE FUNCTION trigger_set_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_timestamp BEFORE UPDATE ON schools FOR EACH ROW EXECUTE PROCEDURE trigger_set_timestamp();
CREATE TRIGGER set_timestamp BEFORE UPDATE ON teachers FOR EACH ROW EXECUTE PROCEDURE trigger_set_timestamp();
CREATE TRIGGER set_timestamp BEFORE UPDATE ON classes FOR EACH ROW EXECUTE PROCEDURE trigger_set_timestamp();
CREATE TRIGGER set_timestamp BEFORE UPDATE ON parents FOR EACH ROW EXECUTE PROCEDURE trigger_set_timestamp();
CREATE TRIGGER set_timestamp BEFORE UPDATE ON students FOR EACH ROW EXECUTE PROCEDURE trigger_set_timestamp();
CREATE TRIGGER set_timestamp BEFORE UPDATE ON absence_records FOR EACH ROW EXECUTE PROCEDURE trigger_set_timestamp();

-- =================================================================
-- ダミーデータの挿入（開発時のテスト用・任意）
-- =================================================================

-- INSERT INTO schools (name, address, phone_number) VALUES
-- ('サンプル小学校', '東京都サンプル区1-2-3', '03-1234-5678');

-- -- 【教員用ユーザー】
-- -- email: teacher@example.com
-- -- password: password
-- INSERT INTO teachers (school_id, name, email, password_hash, is_admin) VALUES
-- (1, '鈴木 太郎 (教員)', 'teacher@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW', TRUE);

-- -- 【保護者用ユーザー】
-- -- email: parent@example.com
-- -- password: password
-- INSERT INTO parents (name, email, password_hash, phone_number) VALUES
-- ('山田 一郎 (保護者)', 'parent@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW', '090-1111-2222');


-- -- ※以下はサンプルの関連データです。
-- INSERT INTO classes (school_id, grade, class_name, academic_year) VALUES
-- (1, 1, '1組', 2025),
-- (1, 1, '2組', 2025);

-- INSERT INTO teacher_class_associations (teacher_id, class_id) VALUES (1, 1);

-- INSERT INTO students (class_id, student_number, name) VALUES
-- (1, '101', '山田 健太'),
-- (1, '102', '山田 さくら'),
-- (1, '201', '日南 太郎');

-- INSERT INTO student_parent_associations (student_id, parent_id) VALUES
-- (1, 1),
-- (2, 1);


-- このハッシュは平文の 'password123' に対応する例です
-- DEFINE password_hash_value text AS '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW';

-- 学校
INSERT INTO schools (id, name, address, phone_number) VALUES (1, '日南振徳高等学校', '東京都サンプル市中央1-1', '03-9876-5432');

-- クラス (7クラス)
INSERT INTO classes (id, school_id, grade, class_name, academic_year) VALUES
(1, 1, 1, '農業', 2025), (2, 1, 1, '工業', 2025),
(3, 1, 2, '農業', 2025), (4, 1, 2, '工業', 2025),
(5, 1, 3, '農業', 2025), (6, 1, 3, '工業', 2025),
(7, 1, 3, '商業', 2025);

-- 教員 (3人)
INSERT INTO teachers (id, school_id, name, email, password_hash, is_admin) VALUES
(1, 1, '鈴木 太郎 (管理者)', 'teacher@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW', true),
(2, 1, '佐藤 花子', 'sato.h@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW', false),
(3, 1, '高橋 健一', 'takahashi.k@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW', false),
(4, 1, '河野 真一', 'skawano@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW', false);

-- 教員とクラスの関連
INSERT INTO teacher_class_associations (teacher_id, class_id) VALUES
(1, 1), (1, 2), -- 鈴木先生は1年生を担当
(2, 3), (2, 4), -- 佐藤先生は2年生を担当
(3, 5), (3, 6), (3, 7), -- 高橋先生は3年生を担当
(4, 7); -- 河野先生は3年生を担当

-- 保護者 (30世帯)
INSERT INTO parents (id, name, email, password_hash) VALUES
(1, '山田 保護者', 'parent@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(2, '田中 保護者', 'tanaka@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(3, '中村 保護者', 'nakamura@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(4, '伊藤 保護者', 'ito@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(5, '渡辺 保護者', 'watanabe@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(6, '山本 保護者', 'yamamoto@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(7, '小林 保護者', 'kobayashi@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(8, '加藤 保護者', 'kato@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(9, '吉田 保護者', 'yoshida@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(10, '佐々木 保護者', 'sasaki@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(11, '山口 保護者', 'yamaguchi@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(12, '松本 保護者', 'matsumoto@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(13, '井上 保護者', 'inoue@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(14, '木村 保護者', 'kimura@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(15, '林 保護者', 'hayashi@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(16, '斎藤 保護者', 'saito@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(17, '清水 保護者', 'shimizu@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(18, '山崎 保護者', 'yamazaki@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(19, '森 保護者', 'mori@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(20, '池田 保護者', 'ikeda@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(21, '橋本 保護者', 'hashimoto@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(22, '阿部 保護者', 'abe@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(23, '石川 保護者', 'ishikawa@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(24, '岡田 保護者', 'okada@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(25, '後藤 保護者', 'goto@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(26, '長谷川 保護者', 'hasegawa@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(27, '村上 保護者', 'murakami@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(28, '近藤 保護者', 'kondo@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(29, '石井 保護者', 'ishii@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW'),
(30, '坂本 保護者', 'sakamoto@example.com', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW');

-- 生徒 (50人)
INSERT INTO students (id, class_id, student_number, name) VALUES
(1, 1, '1001', '山田 太郎'), (2, 1, '1002', '山田 花子'),
(3, 2, '1003', '田中 蓮'), (4, 2, '1004', '田中 結衣'),
(5, 3, '2001', '中村 蒼'), (6, 3, '2002', '中村 莉子'),
(7, 4, '2003', '伊藤 湊'), (8, 4, '2004', '伊藤 凛'),
(9, 5, '3001', '渡辺 陽翔'), (10, 5, '3002', '渡辺 芽依'),
(11, 6, '3003', '山本 樹'), (12, 6, '3004', '山本 杏'),
(13, 7, '3005', '小林 悠真'), (14, 7, '3006', '小林 紬'),
(15, 1, '1005', '加藤 大和'), (16, 1, '1006', '加藤 咲良'),
(17, 2, '1007', '吉田 新'), (18, 2, '1008', '吉田 葵'),
(19, 3, '2005', '佐々木 律'), (20, 3, '2006', '佐々木 詩'),
(21, 4, '2007', '山口 颯'), (22, 4, '2008', '山口 結菜'),
(23, 5, '3007', '松本 伊織'), (24, 5, '3008', '松本 楓'),
(25, 6, '3009', '井上 旭'), (26, 6, '3010', '井上 結月'),
(27, 7, '3011', '木村 湊斗'), (28, 7, '3012', '木村 朱莉'),
(29, 1, '1009', '林 丈'), (30, 1, '1010', '林 琴音'),
(31, 2, '1011', '斎藤 碧'), (32, 2, '1012', '斎藤 翠'),
(33, 3, '2009', '清水 暖'), (34, 3, '2010', '清水 凛花'),
(35, 4, '2011', '山崎 朔'), (36, 4, '2012', '山崎 依茉'),
(37, 5, '3013', '森 蒼大'), (38, 5, '3014', '森 芽生'),
(39, 6, '3015', '池田 結人'), (40, 6, '3016', '池田 莉緒'),
(41, 7, '3017', '橋本 蓮'), (42, 7, '3018', '橋本 陽菜'),
(43, 1, '1013', '阿部 陽向'), (44, 1, '1014', '阿部 咲茉'),
(45, 2, '1015', '石川 悠'), (46, 2, '1016', '石川 澪'),
(47, 3, '2013', '岡田 颯真'), (48, 3, '2014', '岡田 詩織'),
(49, 4, '2015', '後藤 陸'), (50, 4, '2016', '後藤 結愛');

-- 生徒と保護者の関連
INSERT INTO student_parent_associations (student_id, parent_id) VALUES
(1, 1), (2, 1), (3, 2), (4, 2), (5, 3), (6, 3), (7, 4), (8, 4), (9, 5), (10, 5),
(11, 6), (12, 6), (13, 7), (14, 7), (15, 8), (16, 8), (17, 9), (18, 9), (19, 10), (20, 10),
(21, 11), (22, 11), (23, 12), (24, 12), (25, 13), (26, 13), (27, 14), (28, 14), (29, 15), (30, 15),
(31, 16), (32, 16), (33, 17), (34, 17), (35, 18), (36, 18), (37, 19), (38, 19), (39, 20), (40, 20),
(41, 21), (42, 21), (43, 22), (44, 22), (45, 23), (46, 23), (47, 24), (48, 24), (49, 25), (50, 25);

-- 欠席・遅刻連絡 (10件)
INSERT INTO absence_records (student_id, reported_by_parent_id, absence_type, absence_date, reason_category, reason_detail, status, approved_by_teacher_id) VALUES
(1, 1, 'absence', CURRENT_DATE, 'sick', '発熱のため、本日は欠席します。', 'pending', NULL),
(5, 3, 'late', CURRENT_DATE, 'family_matter', '家庭の用事で1時間ほど遅れます。', 'pending', NULL),
(9, 5, 'absence', CURRENT_DATE - 1, 'sick', '体調不良。', 'approved', 3),
(15, 8, 'late', CURRENT_DATE - 2, 'sick', '通院のため遅刻します。', 'approved', 1),
(21, 11, 'absence', CURRENT_DATE - 3, 'family_matter', '親戚の法事に出席するため。', 'approved', 2),
(25, 13, 'late', CURRENT_DATE - 4, 'other', '交通機関の遅延。', 'approved', 3),
(31, 16, 'absence', CURRENT_DATE - 5, 'sick', 'インフルエンザの疑い。', 'approved', 1),
(37, 19, 'absence', CURRENT_DATE - 17, 'other', '', 'approved', 2),
(43, 22, 'late', CURRENT_DATE - 10, 'sick', '歯科検診のため。', 'approved', 1),
(49, 25, 'absence', CURRENT_DATE, 'sick', '風邪気味なので様子を見ます。', 'pending', NULL),
(1, 1, 'late', CURRENT_DATE -2, 'sick', '発熱のため、本日は欠席します。', 'pending', NULL),
(5, 3, 'absence', CURRENT_DATE - 2, 'family_matter', '家庭の用事で1時間ほど遅れます。', 'pending', NULL),
(9, 5, 'absence', CURRENT_DATE - 6, 'sick', '体調不良。', 'approved', 3),
(15, 8, 'late', CURRENT_DATE - 1, 'sick', '通院のため遅刻します。', 'approved', 1),
(21, 11, 'absence', CURRENT_DATE - 2, 'family_matter', '親戚の法事に出席するため。', 'approved', 2),
(25, 13, 'late', CURRENT_DATE, 'other', '交通機関の遅延。', 'approved', 3),
(31, 16, 'late', CURRENT_DATE, 'sick', 'インフルエンザの疑い。', 'approved', 1),
(37, 19, 'absence', CURRENT_DATE, 'other', '', 'pending', 2),
(43, 22, 'late', CURRENT_DATE - 1, 'sick', '歯科検診のため。', 'approved', 1),
(43, 22, 'late', CURRENT_DATE - 12, 'sick', '歯科検診のため。', 'approved', 1),
(49, 25, 'late', CURRENT_DATE - 10, 'sick', '風邪気味なので様子を見ます。', 'pending', NULL);

-- =================================================================
-- シーケンスの値をリセット
-- 手動でIDを挿入した後に、次に自動採番されるIDが重複しないように調整する
-- =================================================================
SELECT setval('schools_id_seq', (SELECT MAX(id) FROM schools));
SELECT setval('teachers_id_seq', (SELECT MAX(id) FROM teachers));
SELECT setval('classes_id_seq', (SELECT MAX(id) FROM classes));
SELECT setval('parents_id_seq', (SELECT MAX(id) FROM parents));
SELECT setval('students_id_seq', (SELECT MAX(id) FROM students));
SELECT setval('absence_records_id_seq', (SELECT MAX(id) FROM absence_records));