-- テーブルが存在する場合は削除して再作成
DROP TABLE IF EXISTS absence_records, student_parent_associations, teacher_class_associations, students, parents, teachers, classes, schools CASCADE;
DROP TYPE IF EXISTS absence_type_enum, reason_category_enum, status_enum;

-- ENUM型（列挙型）の定義
CREATE TYPE absence_type_enum AS ENUM ('absence', 'late');
CREATE TYPE reason_category_enum AS ENUM ('sick', 'family_matter', 'other');
CREATE TYPE status_enum AS ENUM ('pending', 'approved', 'rejected');

-- 各テーブルの作成 (提供された定義と同じ)
CREATE TABLE schools ( id SERIAL PRIMARY KEY, name VARCHAR(255) NOT NULL, address TEXT, phone_number VARCHAR(20), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW() );
CREATE TABLE teachers ( id SERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE, name VARCHAR(255) NOT NULL, email VARCHAR(255) UNIQUE NOT NULL, password_hash VARCHAR(255) NOT NULL, is_admin BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW() );
CREATE TABLE classes ( id SERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE, grade INTEGER NOT NULL, class_name VARCHAR(100) NOT NULL, academic_year INTEGER NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE(school_id, grade, class_name, academic_year) );
CREATE TABLE teacher_class_associations ( teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE, class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE, PRIMARY KEY (teacher_id, class_id) );
CREATE TABLE parents ( id SERIAL PRIMARY KEY, name VARCHAR(255) NOT NULL, email VARCHAR(255) UNIQUE NOT NULL, password_hash VARCHAR(255) NOT NULL, phone_number VARCHAR(20), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW() );
CREATE TABLE students ( id SERIAL PRIMARY KEY, class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL, student_number VARCHAR(50), name VARCHAR(255) NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW() );
CREATE TABLE student_parent_associations ( student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE, parent_id INTEGER NOT NULL REFERENCES parents(id) ON DELETE CASCADE, PRIMARY KEY (student_id, parent_id) );
CREATE TABLE absence_records ( id SERIAL PRIMARY KEY, student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE, reported_by_parent_id INTEGER NOT NULL REFERENCES parents(id) ON DELETE CASCADE, absence_type absence_type_enum NOT NULL, absence_date DATE NOT NULL, reason_category reason_category_enum NOT NULL, reason_detail TEXT, status status_enum NOT NULL DEFAULT 'pending', approved_by_teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL, reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW() );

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
-- ダミーデータの挿入 (ロジック修正版)
-- =================================================================
DO $$
DECLARE
    generated_hash text := '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW';
    i integer;
    j integer;
    student_id_counter integer := 1;
    parent_id_counter integer := 1;
    rand_parent_id integer;
    
    -- ▼▼▼ 不足していた変数をここに追加 ▼▼▼
    rand_student_id integer;
    rand_days_ago integer;
    rand_teacher_id integer;
    rand_status status_enum;
    rand_type absence_type_enum;
    rand_reason reason_category_enum;
    -- ▲▲▲ ここまで追加 ▲▲▲

    last_names text[] := ARRAY['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本', '中村', '小林', '加藤', '吉田', '山田', '佐々木', '山口', '松本', '井上', '木村', '林', '斎藤', '清水', '山崎', '森', '池田', '橋本', '阿部', '石川', '山下', '中島', '石井', '小川'];
    first_names_male text[] := ARRAY['蓮', '陽翔', '湊', '蒼', '樹', '悠真', '大和', '暖', '陽向', '律'];
    first_names_female text[] := ARRAY['陽葵', '凛', '結菜', '芽依', '莉子', '杏', '紬', '葵', '結衣', '詩'];
BEGIN
    INSERT INTO schools (id, name, address) VALUES (1, '日南振徳高等学校', '日南市飫肥1-1');
    -- -- クラス (3学年 x 5学科 = 15クラス)
    -- INSERT INTO classes (id, school_id, grade, class_name, academic_year) VALUES
    -- -- 1年生
    -- (1, 1, 1, '農業科', 2025),
    -- (2, 1, 1, '電気科', 2025),
    -- (3, 1, 1, '商業科', 2025),
    -- (4, 1, 1, '情報科', 2025),
    -- (5, 1, 1, '福祉科', 2025),
    -- -- 2年生
    -- (6, 1, 2, '農業科', 2025),
    -- (7, 1, 2, '電気科', 2025),
    -- (8, 1, 2, '商業科', 2025),
    -- (9, 1, 2, '情報科', 2025),
    -- (10, 1, 2, '福祉科', 2025),
    -- -- 3年生
    -- (11, 1, 3, '農業科', 2025),
    -- (12, 1, 3, '電気科', 2025),
    -- (13, 1, 3, '商業科', 2025),
    -- (14, 1, 3, '情報科', 2025),
    -- (15, 1, 3, '福祉科', 2025);
    INSERT INTO classes (id, school_id, grade, class_name, academic_year) SELECT (g.grade - 1) * 5 + c.class_num, 1, g.grade, c.class_name, 2025 FROM (VALUES (1), (2), (3)) AS g(grade), (VALUES (1, '農業科'), (2, '電気科'), (3, '商業科'), (4, '情報科'), (5, '福祉科')) AS c(class_num, class_name);

    FOR i IN 1..30 LOOP
        INSERT INTO teachers (id, school_id, name, email, password_hash, is_admin) VALUES (i, 1, last_names[i] || '先生', 'teacher' || i || '@example.com', generated_hash, (i <= 3));
    END LOOP;
    FOR i IN 1..15 LOOP INSERT INTO teacher_class_associations (teacher_id, class_id) VALUES (((i-1) % 15) * 2 + 1, i); END LOOP;

    WHILE parent_id_counter <= 130 LOOP
        INSERT INTO parents (id, name, email, password_hash) VALUES (parent_id_counter, last_names[parent_id_counter % 30 + 1] || ' 保護者', 'parent' || parent_id_counter || '@example.com', generated_hash);
        j := CASE WHEN random() > 0.4 THEN 1 ELSE 2 END;
        IF student_id_counter + j > 151 THEN j := 1; END IF;
        FOR i IN 1..j LOOP
            IF student_id_counter > 150 THEN EXIT; END IF;
            INSERT INTO students (id, class_id, student_number, name) VALUES (student_id_counter, floor(random() * 15 + 1)::int, 1000 + student_id_counter, last_names[parent_id_counter % 30 + 1] || ' ' || (CASE WHEN random() > 0.5 THEN first_names_male[floor(random()*10+1)] ELSE first_names_female[floor(random()*10+1)] END));
            INSERT INTO student_parent_associations (student_id, parent_id) VALUES (student_id_counter, parent_id_counter);
            student_id_counter := student_id_counter + 1;
        END LOOP;
        parent_id_counter := parent_id_counter + 1;
    END LOOP;

    FOR rand_days_ago IN 0..60 LOOP
        FOR i IN 1..floor(random() * 28 + 2)::int LOOP
            rand_student_id := floor(random() * 150 + 1)::int;
            SELECT parent_id INTO rand_parent_id FROM student_parent_associations WHERE student_id = rand_student_id LIMIT 1;
            IF rand_parent_id IS NOT NULL THEN
                rand_status := CASE WHEN rand_days_ago > 2 THEN 'approved'::status_enum ELSE 'pending'::status_enum END;
                rand_teacher_id := CASE WHEN rand_status = 'approved' THEN floor(random() * 30 + 1)::int ELSE NULL END;
                rand_type := CASE WHEN random() > 0.3 THEN 'absence'::absence_type_enum ELSE 'late'::absence_type_enum END;
                rand_reason := CASE floor(random() * 3)::int WHEN 0 THEN 'sick'::reason_category_enum WHEN 1 THEN 'family_matter'::reason_category_enum ELSE 'other'::reason_category_enum END;
                INSERT INTO absence_records (student_id, reported_by_parent_id, absence_type, absence_date, reason_category, status, approved_by_teacher_id) VALUES (rand_student_id, rand_parent_id, rand_type, CURRENT_DATE - rand_days_ago, rand_reason, rand_status, rand_teacher_id);
            END IF;
        END LOOP;
    END LOOP;
END $$;

-- 教員
INSERT INTO teachers (id, school_id, name, email, password_hash, is_admin) VALUES (31, 1, '河野 真一', '941574_teacher@g.miyazaki-c.ed.jp', '$2b$12$9Ozgpl5Y3p1GBxRrWBMuZOxVy7sG6YSnEPtLquCXpM.XLYWXaweFW', false);
INSERT INTO teacher_class_associations (teacher_id, class_id) VALUES (31, 14);

-- シーケンスの値をリセット
SELECT setval(pg_get_serial_sequence('schools', 'id'), coalesce(max(id), 1), max(id) IS NOT null) FROM schools;
SELECT setval(pg_get_serial_sequence('teachers', 'id'), coalesce(max(id), 1), max(id) IS NOT null) FROM teachers;
SELECT setval(pg_get_serial_sequence('classes', 'id'), coalesce(max(id), 1), max(id) IS NOT null) FROM classes;
SELECT setval(pg_get_serial_sequence('parents', 'id'), coalesce(max(id), 1), max(id) IS NOT null) FROM parents;
SELECT setval(pg_get_serial_sequence('students', 'id'), coalesce(max(id), 1), max(id) IS NOT null) FROM students;
SELECT setval(pg_get_serial_sequence('absence_records', 'id'), coalesce(max(id), 1), max(id) IS NOT null) FROM absence_records;