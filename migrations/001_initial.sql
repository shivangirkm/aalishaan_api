CREATE TABLE settings (
 id integer PRIMARY KEY CHECK(id=1), brand text NOT NULL, phone text, instagram text, facebook text
);
INSERT INTO settings(id,brand) VALUES(1,'Aalishaan Ghar');

CREATE TABLE cities(id serial PRIMARY KEY, name text NOT NULL);
CREATE UNIQUE INDEX city_name ON cities(lower(name));
CREATE TABLE areas(id serial PRIMARY KEY,city_id integer NOT NULL REFERENCES cities,name text NOT NULL);
CREATE UNIQUE INDEX area_name ON areas(city_id,lower(name));

CREATE TABLE projects(
 id serial PRIMARY KEY, area_id integer NOT NULL REFERENCES areas,
 name text NOT NULL, category text NOT NULL CHECK(category IN ('apartment','shop','plot','industrial')),
 stage text NOT NULL, description text NOT NULL, featured boolean NOT NULL DEFAULT false,
 published boolean NOT NULL DEFAULT false, amenities jsonb NOT NULL, perks jsonb NOT NULL,
 photos jsonb NOT NULL, videos jsonb NOT NULL, start_price bigint NOT NULL CHECK(start_price>0),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX project_search ON projects(area_id,category) WHERE published;
CREATE TABLE units(
 id serial PRIMARY KEY,project_id integer NOT NULL REFERENCES projects,
 label text NOT NULL, bhk integer, floor_no integer, unit_no text,
 size_value double precision NOT NULL CHECK(size_value>0),size_unit text NOT NULL,
 plan_url text NOT NULL, price bigint NOT NULL CHECK(price>0),
 available integer NOT NULL CHECK(available>=0), active boolean NOT NULL DEFAULT true,
 UNIQUE(project_id,label)
);
CREATE INDEX unit_search ON units(project_id,bhk,price) WHERE active;

CREATE TABLE people(
 id serial PRIMARY KEY, role text NOT NULL CHECK(role IN ('guest','buyer','admin')),
 name text,city text,mobile text UNIQUE,email text UNIQUE,password_hash text,
 created_at timestamptz DEFAULT now(),
 CHECK((role='buyer' AND mobile IS NOT NULL) OR (role='admin' AND password_hash IS NOT NULL AND email IS NOT NULL) OR role='guest')
);
CREATE TABLE sessions(
 digest text PRIMARY KEY,person_id integer NOT NULL REFERENCES people ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_owner ON sessions(person_id);
CREATE TABLE favourites(
 person_id integer NOT NULL REFERENCES people ON DELETE CASCADE,
 project_id integer NOT NULL REFERENCES projects,
 created_at timestamptz DEFAULT now(),PRIMARY KEY(person_id,project_id)
);
CREATE TABLE challenges(
 id uuid PRIMARY KEY,session_digest text NOT NULL REFERENCES sessions(digest) ON DELETE CASCADE,
 mobile text NOT NULL, name text NOT NULL, city text NOT NULL,
 unit_id integer NOT NULL REFERENCES units, proof text NOT NULL,
 expires_at timestamptz NOT NULL, attempts integer NOT NULL DEFAULT 0,
 sent_at timestamptz NOT NULL DEFAULT now(), UNIQUE(session_digest)
);
CREATE TABLE sms_limits(mobile_hash text PRIMARY KEY, last_sent timestamptz NOT NULL, window_start timestamptz NOT NULL, sends integer NOT NULL);
CREATE TABLE leads(
 id serial PRIMARY KEY,person_id integer NOT NULL REFERENCES people,unit_id integer NOT NULL REFERENCES units,
 status text NOT NULL DEFAULT 'new', created_at timestamptz DEFAULT now(),
 UNIQUE(person_id,unit_id)
);
CREATE TABLE enquiries(
 id serial PRIMARY KEY,person_id integer NOT NULL REFERENCES people,unit_id integer NOT NULL REFERENCES units,
 message text NOT NULL,status text NOT NULL DEFAULT 'requested',
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_callback ON enquiries(person_id,unit_id) WHERE status IN ('requested','contacted');
CREATE INDEX my_requests ON enquiries(person_id,id);
