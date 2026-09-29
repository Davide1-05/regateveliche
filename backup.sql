--
-- PostgreSQL database dump
--

\restrict bLiZGCtO1BURBpdmSIvUgJofL1QjoY725TFJlVMQxHdm8dOeMrE0bBgKF9zfQbr

-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 18.6 (Ubuntu 18.6-1.pgdg22.04+2)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

ALTER TABLE IF EXISTS ONLY public.user_notification_preferences DROP CONSTRAINT IF EXISTS user_notification_preferences_user_id_fkey;
ALTER TABLE IF EXISTS ONLY public.telemetry_points DROP CONSTRAINT IF EXISTS telemetry_points_registration_id_fkey;
ALTER TABLE IF EXISTS ONLY public.telemetry_points DROP CONSTRAINT IF EXISTS telemetry_points_race_id_fkey;
ALTER TABLE IF EXISTS ONLY public.start_lines DROP CONSTRAINT IF EXISTS start_lines_race_id_fkey;
ALTER TABLE IF EXISTS ONLY public.registrations DROP CONSTRAINT IF EXISTS registrations_user_id_fkey;
ALTER TABLE IF EXISTS ONLY public.registrations DROP CONSTRAINT IF EXISTS registrations_regatta_id_fkey;
ALTER TABLE IF EXISTS ONLY public.regattas DROP CONSTRAINT IF EXISTS regattas_organizer_id_fkey;
ALTER TABLE IF EXISTS ONLY public.regatta_standings DROP CONSTRAINT IF EXISTS regatta_standings_registration_id_fkey;
ALTER TABLE IF EXISTS ONLY public.regatta_standings DROP CONSTRAINT IF EXISTS regatta_standings_regatta_id_fkey;
ALTER TABLE IF EXISTS ONLY public.refresh_tokens DROP CONSTRAINT IF EXISTS refresh_tokens_user_id_fkey;
ALTER TABLE IF EXISTS ONLY public.races DROP CONSTRAINT IF EXISTS races_regatta_id_fkey;
ALTER TABLE IF EXISTS ONLY public.race_results DROP CONSTRAINT IF EXISTS race_results_registration_id_fkey;
ALTER TABLE IF EXISTS ONLY public.race_results DROP CONSTRAINT IF EXISTS race_results_race_id_fkey;
ALTER TABLE IF EXISTS ONLY public.protests DROP CONSTRAINT IF EXISTS protests_regatta_id_fkey;
ALTER TABLE IF EXISTS ONLY public.protests DROP CONSTRAINT IF EXISTS protests_race_id_fkey;
ALTER TABLE IF EXISTS ONLY public.protests DROP CONSTRAINT IF EXISTS protests_protestor_registration_id_fkey;
ALTER TABLE IF EXISTS ONLY public.protests DROP CONSTRAINT IF EXISTS protests_protestee_registration_id_fkey;
ALTER TABLE IF EXISTS ONLY public.payment_transactions DROP CONSTRAINT IF EXISTS payment_transactions_user_id_fkey;
ALTER TABLE IF EXISTS ONLY public.payment_transactions DROP CONSTRAINT IF EXISTS payment_transactions_registration_id_fkey;
ALTER TABLE IF EXISTS ONLY public.ocs_violations DROP CONSTRAINT IF EXISTS ocs_violations_registration_id_fkey;
ALTER TABLE IF EXISTS ONLY public.ocs_violations DROP CONSTRAINT IF EXISTS ocs_violations_race_id_fkey;
ALTER TABLE IF EXISTS ONLY public.notifications DROP CONSTRAINT IF EXISTS notifications_user_id_fkey;
ALTER TABLE IF EXISTS ONLY public.notifications DROP CONSTRAINT IF EXISTS notifications_notice_id_fkey;
ALTER TABLE IF EXISTS ONLY public.notice_board_notices DROP CONSTRAINT IF EXISTS notice_board_notices_regatta_id_fkey;
ALTER TABLE IF EXISTS ONLY public.notice_board_notices DROP CONSTRAINT IF EXISTS notice_board_notices_published_by_fkey;
ALTER TABLE IF EXISTS ONLY public.marks DROP CONSTRAINT IF EXISTS marks_regatta_id_fkey;
ALTER TABLE IF EXISTS ONLY public.marks DROP CONSTRAINT IF EXISTS marks_race_id_fkey;
ALTER TABLE IF EXISTS ONLY public.feature_flags DROP CONSTRAINT IF EXISTS feature_flags_updated_by_fkey;
ALTER TABLE IF EXISTS ONLY public.crew_members DROP CONSTRAINT IF EXISTS crew_members_user_id_fkey;
ALTER TABLE IF EXISTS ONLY public.crew_members DROP CONSTRAINT IF EXISTS crew_members_registration_id_fkey;
ALTER TABLE IF EXISTS ONLY public.club_memberships DROP CONSTRAINT IF EXISTS club_memberships_user_id_fkey;
ALTER TABLE IF EXISTS ONLY public.club_memberships DROP CONSTRAINT IF EXISTS club_memberships_club_id_fkey;
DROP INDEX IF EXISTS public.ix_users_role;
DROP INDEX IF EXISTS public.ix_users_id;
DROP INDEX IF EXISTS public.ix_users_email;
DROP INDEX IF EXISTS public.ix_user_notification_preferences_user_id;
DROP INDEX IF EXISTS public.ix_telemetry_points_timestamp;
DROP INDEX IF EXISTS public.ix_telemetry_points_registration_id;
DROP INDEX IF EXISTS public.ix_telemetry_points_race_id;
DROP INDEX IF EXISTS public.ix_start_lines_start_time;
DROP INDEX IF EXISTS public.ix_start_lines_race_id;
DROP INDEX IF EXISTS public.ix_start_lines_id;
DROP INDEX IF EXISTS public.ix_registrations_user_id;
DROP INDEX IF EXISTS public.ix_registrations_status;
DROP INDEX IF EXISTS public.ix_registrations_signature_hash;
DROP INDEX IF EXISTS public.ix_registrations_regatta_id;
DROP INDEX IF EXISTS public.ix_registrations_id;
DROP INDEX IF EXISTS public.ix_regattas_start_date;
DROP INDEX IF EXISTS public.ix_regattas_organizer_id;
DROP INDEX IF EXISTS public.ix_regattas_id;
DROP INDEX IF EXISTS public.ix_regattas_end_date;
DROP INDEX IF EXISTS public.ix_regatta_standings_registration_id;
DROP INDEX IF EXISTS public.ix_regatta_standings_regatta_id;
DROP INDEX IF EXISTS public.ix_refresh_tokens_user_id;
DROP INDEX IF EXISTS public.ix_refresh_tokens_expires_at;
DROP INDEX IF EXISTS public.ix_races_scheduled_start;
DROP INDEX IF EXISTS public.ix_races_regatta_id;
DROP INDEX IF EXISTS public.ix_races_id;
DROP INDEX IF EXISTS public.ix_race_results_registration_id;
DROP INDEX IF EXISTS public.ix_race_results_race_id;
DROP INDEX IF EXISTS public.ix_protests_regatta_id;
DROP INDEX IF EXISTS public.ix_protests_id;
DROP INDEX IF EXISTS public.ix_protest_user_id;
DROP INDEX IF EXISTS public.ix_protest_regatta_id;
DROP INDEX IF EXISTS public.ix_payment_transactions_user_id;
DROP INDEX IF EXISTS public.ix_payment_transactions_status;
DROP INDEX IF EXISTS public.ix_payment_transactions_registration_id;
DROP INDEX IF EXISTS public.ix_payment_transactions_id;
DROP INDEX IF EXISTS public.ix_ocs_violations_registration_id;
DROP INDEX IF EXISTS public.ix_ocs_violations_race_id;
DROP INDEX IF EXISTS public.ix_notifications_user_id;
DROP INDEX IF EXISTS public.ix_notifications_status;
DROP INDEX IF EXISTS public.ix_notifications_notice_id;
DROP INDEX IF EXISTS public.ix_notifications_id;
DROP INDEX IF EXISTS public.ix_notice_board_notices_regatta_id;
DROP INDEX IF EXISTS public.ix_notice_board_notices_published_at;
DROP INDEX IF EXISTS public.ix_notice_board_notices_notice_type;
DROP INDEX IF EXISTS public.ix_notice_board_notices_id;
DROP INDEX IF EXISTS public.ix_marks_regatta_id;
DROP INDEX IF EXISTS public.ix_marks_race_id;
DROP INDEX IF EXISTS public.ix_marks_id;
DROP INDEX IF EXISTS public.ix_crew_members_user_id;
DROP INDEX IF EXISTS public.ix_crew_members_registration_id;
DROP INDEX IF EXISTS public.ix_crew_members_id;
DROP INDEX IF EXISTS public.ix_crew_members_email;
DROP INDEX IF EXISTS public.ix_clubs_id;
ALTER TABLE IF EXISTS ONLY public.users DROP CONSTRAINT IF EXISTS users_pkey;
ALTER TABLE IF EXISTS ONLY public.user_notification_preferences DROP CONSTRAINT IF EXISTS user_notification_preferences_pkey;
ALTER TABLE IF EXISTS ONLY public.telemetry_points DROP CONSTRAINT IF EXISTS telemetry_points_pkey;
ALTER TABLE IF EXISTS ONLY public.start_lines DROP CONSTRAINT IF EXISTS start_lines_pkey;
ALTER TABLE IF EXISTS ONLY public.registrations DROP CONSTRAINT IF EXISTS registrations_pkey;
ALTER TABLE IF EXISTS ONLY public.regattas DROP CONSTRAINT IF EXISTS regattas_pkey;
ALTER TABLE IF EXISTS ONLY public.regattas DROP CONSTRAINT IF EXISTS regattas_code_key;
ALTER TABLE IF EXISTS ONLY public.regatta_standings DROP CONSTRAINT IF EXISTS regatta_standings_pkey;
ALTER TABLE IF EXISTS ONLY public.refresh_tokens DROP CONSTRAINT IF EXISTS refresh_tokens_pkey;
ALTER TABLE IF EXISTS ONLY public.races DROP CONSTRAINT IF EXISTS races_pkey;
ALTER TABLE IF EXISTS ONLY public.race_results DROP CONSTRAINT IF EXISTS race_results_pkey;
ALTER TABLE IF EXISTS ONLY public.protests DROP CONSTRAINT IF EXISTS protests_pkey;
ALTER TABLE IF EXISTS ONLY public.protest DROP CONSTRAINT IF EXISTS protest_pkey;
ALTER TABLE IF EXISTS ONLY public.payment_transactions DROP CONSTRAINT IF EXISTS payment_transactions_pkey;
ALTER TABLE IF EXISTS ONLY public.ocs_violations DROP CONSTRAINT IF EXISTS ocs_violations_pkey;
ALTER TABLE IF EXISTS ONLY public.notifications DROP CONSTRAINT IF EXISTS notifications_pkey;
ALTER TABLE IF EXISTS ONLY public.notice_board_notices DROP CONSTRAINT IF EXISTS notice_board_notices_pkey;
ALTER TABLE IF EXISTS ONLY public.marks DROP CONSTRAINT IF EXISTS marks_pkey;
ALTER TABLE IF EXISTS ONLY public.feature_flags DROP CONSTRAINT IF EXISTS feature_flags_pkey;
ALTER TABLE IF EXISTS ONLY public.crew_members DROP CONSTRAINT IF EXISTS crew_members_pkey;
ALTER TABLE IF EXISTS ONLY public.clubs DROP CONSTRAINT IF EXISTS clubs_pkey;
ALTER TABLE IF EXISTS ONLY public.clubs DROP CONSTRAINT IF EXISTS clubs_name_key;
ALTER TABLE IF EXISTS ONLY public.clubs DROP CONSTRAINT IF EXISTS clubs_federation_code_key;
ALTER TABLE IF EXISTS ONLY public.club_memberships DROP CONSTRAINT IF EXISTS club_memberships_pkey;
ALTER TABLE IF EXISTS ONLY public.alembic_version DROP CONSTRAINT IF EXISTS alembic_version_pkc;
DROP TABLE IF EXISTS public.users;
DROP TABLE IF EXISTS public.user_notification_preferences;
DROP TABLE IF EXISTS public.telemetry_points;
DROP TABLE IF EXISTS public.start_lines;
DROP TABLE IF EXISTS public.registrations;
DROP TABLE IF EXISTS public.regattas;
DROP TABLE IF EXISTS public.regatta_standings;
DROP TABLE IF EXISTS public.refresh_tokens;
DROP TABLE IF EXISTS public.races;
DROP TABLE IF EXISTS public.race_results;
DROP TABLE IF EXISTS public.protests;
DROP TABLE IF EXISTS public.protest;
DROP TABLE IF EXISTS public.payment_transactions;
DROP TABLE IF EXISTS public.ocs_violations;
DROP TABLE IF EXISTS public.notifications;
DROP TABLE IF EXISTS public.notice_board_notices;
DROP TABLE IF EXISTS public.marks;
DROP TABLE IF EXISTS public.feature_flags;
DROP TABLE IF EXISTS public.crew_members;
DROP TABLE IF EXISTS public.clubs;
DROP TABLE IF EXISTS public.club_memberships;
DROP TABLE IF EXISTS public.alembic_version;
SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: alembic_version; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.alembic_version (
    version_num character varying(32) NOT NULL
);


--
-- Name: club_memberships; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.club_memberships (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    club_id uuid NOT NULL,
    role character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: clubs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.clubs (
    id uuid NOT NULL,
    name character varying NOT NULL,
    federation_code character varying,
    email character varying NOT NULL,
    phone character varying,
    address character varying,
    city character varying,
    postal_code character varying,
    certification_level character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    country character varying
);


--
-- Name: crew_members; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.crew_members (
    id uuid NOT NULL,
    registration_id uuid NOT NULL,
    user_id uuid,
    full_name character varying NOT NULL,
    email character varying NOT NULL,
    phone character varying,
    role character varying NOT NULL,
    status character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: feature_flags; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.feature_flags (
    key character varying NOT NULL,
    enabled boolean NOT NULL,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: marks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.marks (
    id uuid NOT NULL,
    race_id uuid,
    mark_letter character varying NOT NULL,
    mark_type character varying NOT NULL,
    latitude double precision NOT NULL,
    longitude double precision NOT NULL,
    is_robotic boolean NOT NULL,
    device_id character varying,
    current_latitude double precision,
    current_longitude double precision,
    battery_level integer,
    last_heartbeat timestamp without time zone,
    created_at timestamp with time zone DEFAULT now(),
    regatta_id uuid NOT NULL
);


--
-- Name: notice_board_notices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notice_board_notices (
    id uuid NOT NULL,
    regatta_id uuid,
    title character varying NOT NULL,
    content character varying NOT NULL,
    notice_type character varying NOT NULL,
    priority character varying NOT NULL,
    published_by uuid NOT NULL,
    published_at timestamp with time zone DEFAULT now(),
    valid_from timestamp without time zone,
    valid_until timestamp without time zone,
    is_active boolean NOT NULL,
    is_pinned boolean NOT NULL,
    attachment_url character varying,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notifications (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    notice_id uuid,
    title character varying NOT NULL,
    message character varying NOT NULL,
    channel character varying NOT NULL,
    status character varying NOT NULL,
    device_token character varying,
    phone_number character varying,
    provider_message_id character varying,
    read_at timestamp without time zone,
    delivered_at timestamp without time zone,
    retry_count integer NOT NULL,
    max_retries integer NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: ocs_violations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ocs_violations (
    id uuid NOT NULL,
    race_id uuid NOT NULL,
    registration_id uuid NOT NULL,
    violation_time timestamp with time zone NOT NULL,
    position_latitude double precision NOT NULL,
    position_longitude double precision NOT NULL,
    evidence_telemetry_id uuid,
    is_disqualified boolean NOT NULL,
    penalty_applied character varying NOT NULL
);


--
-- Name: payment_transactions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.payment_transactions (
    id uuid NOT NULL,
    registration_id uuid,
    user_id uuid NOT NULL,
    amount double precision NOT NULL,
    currency character varying NOT NULL,
    payment_method character varying NOT NULL,
    gateway_transaction_id character varying,
    gateway_provider character varying,
    status character varying NOT NULL,
    gateway_response character varying,
    refund_amount double precision,
    refund_reason character varying,
    refunded_at timestamp without time zone,
    transaction_date timestamp with time zone DEFAULT now(),
    completed_at timestamp without time zone,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: protest; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.protest (
    id uuid NOT NULL,
    regatta_id uuid NOT NULL,
    user_id uuid NOT NULL,
    protested_boat_name character varying NOT NULL,
    rule_infringed character varying NOT NULL,
    incident_description character varying NOT NULL,
    incident_time character varying,
    status character varying NOT NULL,
    jury_decision character varying,
    filed_at timestamp without time zone NOT NULL
);


--
-- Name: protests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.protests (
    id uuid NOT NULL,
    regatta_id uuid NOT NULL,
    race_id uuid,
    protestor_registration_id uuid NOT NULL,
    protestee_registration_id uuid NOT NULL,
    rule_broken character varying NOT NULL,
    description character varying NOT NULL,
    evidence_gps_latitude double precision,
    evidence_gps_longitude double precision,
    evidence_timestamp timestamp without time zone,
    evidence_video_url character varying,
    submitted_at timestamp with time zone DEFAULT now(),
    status character varying NOT NULL,
    decision character varying,
    decided_at timestamp without time zone,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: race_results; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.race_results (
    id uuid NOT NULL,
    race_id uuid NOT NULL,
    registration_id uuid NOT NULL,
    finish_time timestamp without time zone,
    net_time interval,
    "position" integer,
    points double precision,
    scoring_code character varying,
    handicap_rating double precision,
    corrected_time interval,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: races; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.races (
    id uuid NOT NULL,
    regatta_id uuid NOT NULL,
    race_number integer NOT NULL,
    scheduled_start timestamp without time zone NOT NULL,
    actual_start timestamp without time zone,
    course_type character varying NOT NULL,
    status character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: refresh_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.refresh_tokens (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    token_hash character varying NOT NULL,
    expires_at timestamp without time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: regatta_standings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.regatta_standings (
    id uuid NOT NULL,
    regatta_id uuid NOT NULL,
    registration_id uuid NOT NULL,
    total_points double precision NOT NULL,
    net_points double precision NOT NULL,
    races_completed integer NOT NULL,
    overall_position integer,
    last_updated timestamp with time zone DEFAULT now()
);


--
-- Name: regattas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.regattas (
    id uuid NOT NULL,
    name character varying NOT NULL,
    code character varying NOT NULL,
    organizer_id uuid NOT NULL,
    start_date timestamp without time zone NOT NULL,
    end_date timestamp without time zone NOT NULL,
    latitude double precision,
    longitude double precision,
    scoring_class character varying NOT NULL,
    status character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    entry_fee double precision DEFAULT '0'::double precision NOT NULL,
    max_boats integer
);


--
-- Name: registrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.registrations (
    id uuid NOT NULL,
    regatta_id uuid NOT NULL,
    user_id uuid NOT NULL,
    boat_class character varying NOT NULL,
    hull_number character varying,
    sail_number character varying NOT NULL,
    skipper_name character varying NOT NULL,
    crew_names character varying,
    signature_hash character varying NOT NULL,
    signature_timestamp timestamp without time zone,
    signature_certificate character varying,
    registration_fee double precision NOT NULL,
    payment_status character varying NOT NULL,
    status character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: start_lines; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.start_lines (
    id uuid NOT NULL,
    race_id uuid NOT NULL,
    p1_latitude character varying(50),
    p1_longitude character varying(50),
    p2_latitude character varying(50),
    p2_longitude character varying(50),
    start_time timestamp with time zone NOT NULL,
    on_course_side character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: telemetry_points; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.telemetry_points (
    id uuid NOT NULL,
    registration_id uuid NOT NULL,
    race_id uuid NOT NULL,
    latitude character varying(50),
    longitude character varying(50),
    altitude character varying(50),
    hdop double precision NOT NULL,
    fix_type character varying NOT NULL,
    speed_over_ground double precision NOT NULL,
    course_over_ground double precision NOT NULL,
    heading double precision,
    "timestamp" timestamp with time zone DEFAULT now()
);


--
-- Name: user_notification_preferences; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_notification_preferences (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    app_notifications_enabled boolean NOT NULL,
    whatsapp_enabled boolean NOT NULL,
    sms_enabled boolean NOT NULL,
    notification_phone character varying,
    quiet_hours_start integer,
    quiet_hours_end integer,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id uuid NOT NULL,
    email character varying NOT NULL,
    hashed_password character varying NOT NULL,
    full_name character varying,
    role character varying NOT NULL,
    is_active boolean NOT NULL,
    is_verified boolean NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    fiv_number character varying,
    avatar_url character varying,
    operational_status character varying
);


--
-- Data for Name: alembic_version; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.alembic_version (version_num) FROM stdin;
549978b32ad2
\.


--
-- Data for Name: club_memberships; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.club_memberships (id, user_id, club_id, role, created_at) FROM stdin;
\.


--
-- Data for Name: clubs; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.clubs (id, name, federation_code, email, phone, address, city, postal_code, certification_level, created_at, country) FROM stdin;
4015f16d-b091-4244-b073-c6abce77721c	Circolo Vela Genova	1367	davidecapitano2@gmail.com	3456873456		Napoli	80121	bronze	2026-08-12 15:21:57.115143-04	Italia
e3a9796d-5f9c-449b-b5bc-47ea2bb6d7f0	Yatch Club Italiano	1234	davidecapitano@gmail.com	3505352578	Vis Piazza Quattro Novembre , 3	Manocalzati	83030	bronze	2026-08-12 15:16:41.559707-04	Italia
a3d874d5-eaf5-403f-8748-d8a67dff6326	New York Yacht Club	140228J	davidecapitano@gmail.com					gold	2026-09-21 17:41:35.187963-04	Stati Uniti
c865366c-72aa-4c4a-9067-611f103f1550	Circolo Vela Napoli	1345	davidecapitano1@gmail.com	3334862068		Avellino	83100	bronze	2026-08-12 15:17:07.635099-04	Italia
\.


--
-- Data for Name: crew_members; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.crew_members (id, registration_id, user_id, full_name, email, phone, role, status, created_at) FROM stdin;
eac84281-6fd1-458d-b1ee-ec06aabba140	beb339a7-9884-4fdb-8106-ac79e2451203	\N	Marco ruggiero	marco.ruggiero@gmail.com	3345678901	skipper	confirmed	2026-09-08 13:54:24.507666-04
0edb78fe-9794-4aa5-92bd-773392f2f36c	beb339a7-9884-4fdb-8106-ac79e2451203	\N	Andrea Conti	andrea.conti@gmail.com	3471122334	helm	confirmed	2026-09-08 13:54:24.507929-04
9ca73426-56ce-4891-84b4-6e40ad8c9a51	3373a4da-f066-41d9-9b51-a2a22674bc39	\N	Matteo De Luca	matteo.deluca@gmail.com	3204455667	skipper	confirmed	2026-09-08 13:58:51.281252-04
c4208d87-f80c-459c-87cc-cd8c6ed32a32	3373a4da-f066-41d9-9b51-a2a22674bc39	\N	Sofia Ferri	sofia.ferri@gmail.com	3497788990	tactician	confirmed	2026-09-08 13:58:51.2814-04
0e657522-1149-402f-a864-4de159028e1e	44bc170e-7f12-4ad1-9a1d-842db5ab4115	\N	Alessandra Battista	ale.battista@gmail.com	3334445555	skipper	confirmed	2026-09-15 15:01:43.713714-04
2b405a87-a6b2-4a06-8b24-de6a6bf57b2b	44bc170e-7f12-4ad1-9a1d-842db5ab4115	\N	Sabino Picariello	sab.pic@gmail.com	3456787654	helm	confirmed	2026-09-15 15:01:43.714106-04
5805345b-7d10-4ff0-8f17-3fff9929180a	44bc170e-7f12-4ad1-9a1d-842db5ab4115	\N	Guido Festa	guido.festa@gmail.com	29475827465	tactician	confirmed	2026-09-15 15:01:43.714476-04
f5d89ccc-c587-4f8b-808e-40158d249d27	452ba3d4-abb6-4609-9731-b6af367b9d65	\N	Paolo Perrillo	paolo.perrilo@gmail.com	3457432111	skipper	confirmed	2026-09-16 17:09:09.250417-04
6c4d81bf-b34a-4677-9558-82ecb6824086	07b552f0-e3c2-4976-8a40-3b26b855463f	\N	Guido Genovese	guido.genovese@gmail.com	3334398008	skipper	confirmed	2026-09-17 08:11:09.479019-04
0ed43af5-10c3-4e4c-b5e2-b16d06a4243d	97f12229-a276-4983-877f-fbf257419589	\N	Lorenzo Adamo	lorenzo.adamo@gmail.com	3219086754	skipper	confirmed	2026-09-17 08:26:20.712814-04
57428511-fe33-4567-94f9-04121f5665ee	ce0fca30-93f0-4f94-8362-b521d95e3bf9	\N	Giorgio Magliaro	giorgio.magliaro@gmail.com	3567437777	skipper	confirmed	2026-09-17 09:22:50.479903-04
dd21f26c-4e0d-46a9-ba52-d417945601e1	f5075826-9cc6-4606-8082-01dab16233a9	\N	Davide Marinaio	davide.marinaio@gmail.com		skipper	confirmed	2026-09-21 18:55:21.56308-04
40690313-d253-441f-8fe7-4e141a5d3c51	ca9ea8a8-628c-4a47-ae0d-9d93554e990d	\N	Davide Marinaio	davidemarinaio@gmail.com		skipper	confirmed	2026-09-22 15:52:10.036551-04
42f29728-86ac-4df7-b888-7347b74dee92	df490a8a-7a0c-4512-a272-d34bc2dcb42c	\N	Luca Argentero	luca.argentero@gmail.com		skipper	confirmed	2026-09-22 16:10:07.328635-04
d129f351-be1d-45e1-8942-23f72af0a621	e1767301-e4dc-493a-8c72-ade5e180d369	\N	Armando Spagnuolo	armando.spagnuolo@gmail.com		skipper	confirmed	2026-09-26 15:20:50.864019-04
873cafdc-93ef-45c0-a358-a3d64ea54653	14ccaedc-4b3f-42b5-8d85-7f74f1c6acb1	\N	Armando Scoppettuoli	armando.scoppettuoli@gmail.com		skipper	confirmed	2026-09-26 15:22:24.287067-04
\.


--
-- Data for Name: feature_flags; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.feature_flags (key, enabled, updated_by, updated_at) FROM stdin;
tactical_dashboard	t	6f0c2247-a8f4-4e91-baf1-32e371961898	2026-09-24 14:43:55.694414-04
\.


--
-- Data for Name: marks; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.marks (id, race_id, mark_letter, mark_type, latitude, longitude, is_robotic, device_id, current_latitude, current_longitude, battery_level, last_heartbeat, created_at, regatta_id) FROM stdin;
cb0d1a15-6b52-40dd-b126-4cde847f7ca0	\N	A	windward	40.68376227690408	14.00138854980469	f	\N	\N	\N	\N	\N	2026-09-13 10:44:24.297218-04	86780740-ced7-44a9-a3aa-25ed57093c2f
7072e304-8207-4370-b495-238220a7f4a1	\N	B	leeward	40.61082491956405	14.101638793945314	f	\N	\N	\N	\N	\N	2026-09-13 10:44:36.493533-04	86780740-ced7-44a9-a3aa-25ed57093c2f
90b1ed5e-00ab-43c6-b57f-1482f995884a	\N	C	gate_left	40.71707851579789	14.05906677246094	f	\N	\N	\N	\N	\N	2026-09-13 10:44:40.693993-04	86780740-ced7-44a9-a3aa-25ed57093c2f
484fc149-0e56-4e9f-8e31-80e3aa5de5bc	\N	D	gate_right	40.643135583312805	14.170303344726564	f	\N	\N	\N	\N	\N	2026-09-13 10:44:45.992301-04	86780740-ced7-44a9-a3aa-25ed57093c2f
5c066a32-0647-40f7-a4c5-c0078b09ae8d	\N	E	finish	40.77846164090355	14.23484802246094	f	\N	\N	\N	\N	\N	2026-09-13 10:44:51.168991-04	86780740-ced7-44a9-a3aa-25ed57093c2f
a88593bb-c156-42e7-a683-50041fdd87f5	\N	F	finish	40.72644570551446	14.32273864746094	f	\N	\N	\N	\N	\N	2026-09-13 10:44:52.999178-04	86780740-ced7-44a9-a3aa-25ed57093c2f
a43ba5df-d313-46a6-a14b-834a5fb7b654	\N	A	windward	55.18086861637155	15.224390880224487	f	\N	\N	\N	\N	\N	2026-09-16 14:18:51.342168-04	3de0d1f6-37ba-4082-b5d2-d9e23a240bc4
7b62fc2d-32cd-4041-ba7d-f1740a5a3e36	\N	B	leeward	55.221581840357146	15.434425969022728	f	\N	\N	\N	\N	\N	2026-09-16 14:18:56.360026-04	3de0d1f6-37ba-4082-b5d2-d9e23a240bc4
1535a9f3-cbc5-4726-804c-82820bd4dbff	\N	C	leeward	55.12599659746949	15.338331483951654	f	\N	\N	\N	\N	\N	2026-09-16 14:19:00.386871-04	3de0d1f6-37ba-4082-b5d2-d9e23a240bc4
e15ed523-e015-484c-94b2-51e66af86e08	\N	D	gate_left	55.07262004976554	15.453644866036928	f	\N	\N	\N	\N	\N	2026-09-16 14:19:02.618195-04	3de0d1f6-37ba-4082-b5d2-d9e23a240bc4
96430f72-575a-495c-bfd0-76eaead2e4fd	\N	E	gate_right	55.16284756426988	15.6389699443883	f	\N	\N	\N	\N	\N	2026-09-16 14:19:04.384378-04	3de0d1f6-37ba-4082-b5d2-d9e23a240bc4
a6ca1454-8c78-4f44-aa3c-7b8b08aaa0dc	\N	F	finish	54.90755479571142	15.8637248163101	f	\N	\N	\N	\N	\N	2026-09-16 14:19:09.652164-04	3de0d1f6-37ba-4082-b5d2-d9e23a240bc4
f8b1c0b5-8dc8-4dc5-8b82-5d21297255f9	\N	G	finish	55.03355080806977	16.033949332721757	f	\N	\N	\N	\N	\N	2026-09-16 14:19:13.745581-04	3de0d1f6-37ba-4082-b5d2-d9e23a240bc4
\.


--
-- Data for Name: notice_board_notices; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.notice_board_notices (id, regatta_id, title, content, notice_type, priority, published_by, published_at, valid_from, valid_until, is_active, is_pinned, attachment_url, created_at) FROM stdin;
\.


--
-- Data for Name: notifications; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.notifications (id, user_id, notice_id, title, message, channel, status, device_token, phone_number, provider_message_id, read_at, delivered_at, retry_count, max_retries, created_at) FROM stdin;
\.


--
-- Data for Name: ocs_violations; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.ocs_violations (id, race_id, registration_id, violation_time, position_latitude, position_longitude, evidence_telemetry_id, is_disqualified, penalty_applied) FROM stdin;
\.


--
-- Data for Name: payment_transactions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.payment_transactions (id, registration_id, user_id, amount, currency, payment_method, gateway_transaction_id, gateway_provider, status, gateway_response, refund_amount, refund_reason, refunded_at, transaction_date, completed_at, created_at) FROM stdin;
20e371fb-7f2c-4c1e-b48a-bd3cb9fdf931	\N	6f0c2247-a8f4-4e91-baf1-32e371961898	150	EUR	card	\N	\N	success	\N	0	\N	\N	2026-09-17 08:24:13.451084-04	\N	2026-09-17 08:24:13.451369-04
d7af7b1a-2756-451b-9ec8-43e07a374aca	\N	6f0c2247-a8f4-4e91-baf1-32e371961898	150	EUR	google_pay	\N	\N	success	\N	0	\N	\N	2026-09-17 08:26:40.994982-04	\N	2026-09-17 08:26:40.995147-04
86b61ecc-f7de-4fe4-8d57-6607055b51e3	\N	6f0c2247-a8f4-4e91-baf1-32e371961898	150	EUR	apple_pay	\N	\N	success	\N	0	\N	\N	2026-09-17 08:31:12.192919-04	\N	2026-09-17 08:31:12.193114-04
18e35b0f-dead-4a41-a461-cf3b2b685d35	f5075826-9cc6-4606-8082-01dab16233a9	6f0c2247-a8f4-4e91-baf1-32e371961898	150	EUR	apple_pay	\N	\N	success	\N	0	\N	\N	2026-09-21 18:55:21.52443-04	\N	2026-09-21 18:55:21.524541-04
0516180b-5f33-446b-bf85-63558d1786ed	ca9ea8a8-628c-4a47-ae0d-9d93554e990d	6f0c2247-a8f4-4e91-baf1-32e371961898	140	EUR	cash_on_delivery	\N	\N	success	\N	0	\N	\N	2026-09-22 15:52:10.00979-04	\N	2026-09-22 15:52:10.00991-04
892fc04b-cd36-448e-a098-b8158aff3f9e	df490a8a-7a0c-4512-a272-d34bc2dcb42c	6f0c2247-a8f4-4e91-baf1-32e371961898	140	EUR	cash_on_delivery	\N	\N	success	\N	0	\N	\N	2026-09-22 16:10:07.311218-04	\N	2026-09-22 16:10:07.311324-04
aecfc37f-8f7b-40c8-8684-d5cc74c34da4	e1767301-e4dc-493a-8c72-ade5e180d369	6f0c2247-a8f4-4e91-baf1-32e371961898	100	EUR	card	\N	\N	success	\N	0	\N	\N	2026-09-26 15:20:50.828913-04	\N	2026-09-26 15:20:50.829051-04
cb58cf7f-5903-486f-b5ff-804e03c2d1a9	14ccaedc-4b3f-42b5-8d85-7f74f1c6acb1	6f0c2247-a8f4-4e91-baf1-32e371961898	100	EUR	apple_pay	\N	\N	success	\N	0	\N	\N	2026-09-26 15:22:24.277261-04	\N	2026-09-26 15:22:24.277409-04
\.


--
-- Data for Name: protest; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.protest (id, regatta_id, user_id, protested_boat_name, rule_infringed, incident_description, incident_time, status, jury_decision, filed_at) FROM stdin;
\.


--
-- Data for Name: protests; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.protests (id, regatta_id, race_id, protestor_registration_id, protestee_registration_id, rule_broken, description, evidence_gps_latitude, evidence_gps_longitude, evidence_timestamp, evidence_video_url, submitted_at, status, decision, decided_at, created_at) FROM stdin;
dbada7f6-e4fe-447b-ad68-4fad71a95924	e91835b5-1930-49d4-98bc-3eafe11b402d	\N	f5075826-9cc6-4606-8082-01dab16233a9	df490a8a-7a0c-4512-a272-d34bc2dcb42c	RRS 11 - Stessa mure, sovrapposte (Sopravento / Sottovento)	La barca ITA-5555 e la mia barca scendono in poppa parallele. La mia barca ITA-5555 si trova a sopravento e poggiando si avvicina troppo alla nostra, che non ha spazio per manovrare	\N	\N	2026-09-22 16:20:13.942461	\N	2026-09-22 16:20:13.942566-04	scheduled	Udienza fissata per il giorno 28/11/2026 alle ore 10:00	2026-09-25 09:00:55.263317	2026-09-22 16:20:13.94257-04
\.


--
-- Data for Name: race_results; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.race_results (id, race_id, registration_id, finish_time, net_time, "position", points, scoring_code, handicap_rating, corrected_time, created_at) FROM stdin;
31d9e99c-69ab-4105-993f-bf1cc76db9fc	1f086ce1-578e-44be-90e0-37b245cc6b0b	3373a4da-f066-41d9-9b51-a2a22674bc39	2026-09-26 07:41:05.849	00:12:08	\N	\N	WRS	\N	00:11:05	2026-09-16 14:13:55.492671-04
bc584b2e-bf09-47f2-aacd-d654f156849f	1f086ce1-578e-44be-90e0-37b245cc6b0b	beb339a7-9884-4fdb-8106-ac79e2451203	2026-09-26 07:40:04.849	00:11:07	\N	\N	WRS	\N	00:10:36.2	2026-09-16 14:13:55.486036-04
d734b422-2ae2-4a1e-998f-46d7f0129448	1f086ce1-578e-44be-90e0-37b245cc6b0b	97f12229-a276-4983-877f-fbf257419589	2026-09-26 07:43:35.849	00:14:38	\N	\N	WRS	\N	00:13:57.4	2026-09-17 13:01:49.118025-04
e20bf1a9-a3bf-44cf-afbd-ddef5a45dc9f	1f086ce1-578e-44be-90e0-37b245cc6b0b	ce0fca30-93f0-4f94-8362-b521d95e3bf9	2026-09-26 07:44:54.849	00:15:57	\N	\N	WRS	\N	00:16:51.5	2026-09-17 13:01:49.123043-04
ee5f9455-8444-48c6-b9b6-c5e028540517	1f086ce1-578e-44be-90e0-37b245cc6b0b	07b552f0-e3c2-4976-8a40-3b26b855463f	2026-09-26 07:42:30.849	00:13:33	\N	\N	WRS	\N	00:12:39.2	2026-09-17 13:01:49.112793-04
\.


--
-- Data for Name: races; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.races (id, regatta_id, race_number, scheduled_start, actual_start, course_type, status, created_at) FROM stdin;
1f086ce1-578e-44be-90e0-37b245cc6b0b	3de0d1f6-37ba-4082-b5d2-d9e23a240bc4	1	2026-09-16 10:00:51.018	\N	WRS Course	completed	2026-09-16 14:00:51.057845-04
\.


--
-- Data for Name: refresh_tokens; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.refresh_tokens (id, user_id, token_hash, expires_at, created_at) FROM stdin;
\.


--
-- Data for Name: regatta_standings; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.regatta_standings (id, regatta_id, registration_id, total_points, net_points, races_completed, overall_position, last_updated) FROM stdin;
\.


--
-- Data for Name: regattas; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.regattas (id, name, code, organizer_id, start_date, end_date, latitude, longitude, scoring_class, status, created_at, entry_fee, max_boats) FROM stdin;
3de0d1f6-37ba-4082-b5d2-d9e23a240bc4	Dave Regatta	1234	e3a9796d-5f9c-449b-b5bc-47ea2bb6d7f0	2026-09-24 00:00:00	2026-09-30 00:00:00	55.1234	15.4567	IRC	open	2026-08-12 17:11:22.812665-04	0	50
86780740-ced7-44a9-a3aa-25ed57093c2f	Armando Regatta	5678	c865366c-72aa-4c4a-9067-611f103f1550	2026-10-15 00:00:00	2026-10-30 00:00:00	40.7333	14.2667	ORC	open	2026-09-13 10:43:45.295392-04	100	50
e91835b5-1930-49d4-98bc-3eafe11b402d	American's Cup	7777	a3d874d5-eaf5-403f-8748-d8a67dff6326	2026-09-30 00:00:00	2026-11-08 00:00:00	-18.669	47	ORC	completed	2026-09-21 17:46:24.336831-04	140	10
\.


--
-- Data for Name: registrations; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.registrations (id, regatta_id, user_id, boat_class, hull_number, sail_number, skipper_name, crew_names, signature_hash, signature_timestamp, signature_certificate, registration_fee, payment_status, status, created_at, updated_at) FROM stdin;
beb339a7-9884-4fdb-8106-ac79e2451203	3de0d1f6-37ba-4082-b5d2-d9e23a240bc4	6f0c2247-a8f4-4e91-baf1-32e371961898	IRC	Swan 42	ITA-14892	Marco ruggiero	["Marco ruggiero","Andrea Conti"]	sha256:SVRBLTE0ODkyMTc4ODg3NTY2NDQ2NA==	\N	\N	0	pending	confirmed	2026-09-08 13:54:24.486667-04	2026-09-08 13:54:24.48667-04
3373a4da-f066-41d9-9b51-a2a22674bc39	3de0d1f6-37ba-4082-b5d2-d9e23a240bc4	6f0c2247-a8f4-4e91-baf1-32e371961898	IRC	Grand Soleil 44	ITA-90812	Matteo De Luca	["Matteo De Luca","Sofia Ferri"]	sha256:SVRBLTkwODEyMTc4ODg3NTkzMTI1OQ==	\N	\N	0	pending	confirmed	2026-09-08 13:58:51.277472-04	2026-09-08 13:58:51.277474-04
44bc170e-7f12-4ad1-9a1d-842db5ab4115	86780740-ced7-44a9-a3aa-25ed57093c2f	6f0c2247-a8f4-4e91-baf1-32e371961898	ORC	J/70	ITA-7213	Alessandra Battista	["Alessandra Battista","Sabino Picariello","Guido Festa"]	sha256:SVRBLTcyMTMxNzg5NDg0NTAzNjE2	\N	\N	0	pending	confirmed	2026-09-15 15:01:43.675362-04	2026-09-15 15:01:43.675367-04
452ba3d4-abb6-4609-9731-b6af367b9d65	86780740-ced7-44a9-a3aa-25ed57093c2f	6f0c2247-a8f4-4e91-baf1-32e371961898	ORC	J/70	ITA-9087	Paolo Perrillo	["Paolo Perrillo"]	sha256:SVRBLTkwODcxNzg5NTc4NTQ5MjI2	\N	\N	0	pending	confirmed	2026-09-16 17:09:09.24425-04	2026-09-16 17:09:09.244252-04
07b552f0-e3c2-4976-8a40-3b26b855463f	3de0d1f6-37ba-4082-b5d2-d9e23a240bc4	6f0c2247-a8f4-4e91-baf1-32e371961898	IRC	J/70	ITA-4565	Guido Genovese	["Guido Genovese"]	sha256:SVRBLTQ1NjUxNzg5NjMyNjY5NDA3	\N	\N	0	pending	confirmed	2026-09-17 08:11:09.458235-04	2026-09-17 08:11:09.458241-04
97f12229-a276-4983-877f-fbf257419589	3de0d1f6-37ba-4082-b5d2-d9e23a240bc4	6f0c2247-a8f4-4e91-baf1-32e371961898	IRC	J/70	ITA-6754	Lorenzo Adamo	["Lorenzo Adamo"]	sha256:SVRBLTY3NTQxNzg5NjMzNTgwNjQy	\N	\N	0	pending	confirmed	2026-09-17 08:26:20.702854-04	2026-09-17 08:26:20.70286-04
ce0fca30-93f0-4f94-8362-b521d95e3bf9	3de0d1f6-37ba-4082-b5d2-d9e23a240bc4	6f0c2247-a8f4-4e91-baf1-32e371961898	IRC	Melges 24	ITA-7999	Giorgio Magliaro	["Giorgio Magliaro"]	sha256:SVRBLTc5OTkxNzg5NjM2OTcwNDIx	\N	\N	0	pending	confirmed	2026-09-17 09:22:50.464562-04	2026-09-17 09:22:50.464567-04
f5075826-9cc6-4606-8082-01dab16233a9	e91835b5-1930-49d4-98bc-3eafe11b402d	6f0c2247-a8f4-4e91-baf1-32e371961898	ORC	J/70	USA-8765	Davide Marinaio	["Davide Marinaio"]	sha256:VVNBLTg3NjUxNzkwMDE2OTE1MDE4	\N	\N	150	completed	confirmed	2026-09-21 18:55:21.554095-04	2026-09-21 18:55:21.554098-04
ca9ea8a8-628c-4a47-ae0d-9d93554e990d	e91835b5-1930-49d4-98bc-3eafe11b402d	6f0c2247-a8f4-4e91-baf1-32e371961898	ORC	J/50	ITA-1010	Davide Marinaio	["Davide Marinaio"]	sha256:SVRBLTEwMTAxNzkwMDkyMzIyNDc5	\N	\N	140	completed	confirmed	2026-09-22 15:52:10.029696-04	2026-09-22 15:52:10.029698-04
df490a8a-7a0c-4512-a272-d34bc2dcb42c	e91835b5-1930-49d4-98bc-3eafe11b402d	6f0c2247-a8f4-4e91-baf1-32e371961898	ORC	F/44	ITA-5555	Luca Argentero	["Luca Argentero"]	sha256:SVRBLTU1NTUxNzkwMDkzNDA0NTc4	\N	\N	140	completed	confirmed	2026-09-22 16:10:07.322758-04	2026-09-22 16:10:07.32276-04
e1767301-e4dc-493a-8c72-ade5e180d369	86780740-ced7-44a9-a3aa-25ed57093c2f	6f0c2247-a8f4-4e91-baf1-32e371961898	ORC	J/70	ITA-9090	Armando Spagnuolo	["Armando Spagnuolo"]	sha256:SVRBLTkwOTAxNzkwNDM2MDE3MjAz	\N	\N	100	completed	confirmed	2026-09-26 15:20:50.855094-04	2026-09-26 15:20:50.855096-04
14ccaedc-4b3f-42b5-8d85-7f74f1c6acb1	86780740-ced7-44a9-a3aa-25ed57093c2f	6f0c2247-a8f4-4e91-baf1-32e371961898	ORC	J/50	ITA-9090	Armando Scoppettuoli	["Armando Scoppettuoli"]	sha256:SVRBLTkwOTAxNzkwNDM2MTMyMDIy	\N	\N	100	completed	confirmed	2026-09-26 15:22:24.283542-04	2026-09-26 15:22:24.283545-04
\.


--
-- Data for Name: start_lines; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.start_lines (id, race_id, p1_latitude, p1_longitude, p2_latitude, p2_longitude, start_time, on_course_side, created_at) FROM stdin;
\.


--
-- Data for Name: telemetry_points; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.telemetry_points (id, registration_id, race_id, latitude, longitude, altitude, hdop, fix_type, speed_over_ground, course_over_ground, heading, "timestamp") FROM stdin;
\.


--
-- Data for Name: user_notification_preferences; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.user_notification_preferences (id, user_id, app_notifications_enabled, whatsapp_enabled, sms_enabled, notification_phone, quiet_hours_start, quiet_hours_end, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.users (id, email, hashed_password, full_name, role, is_active, is_verified, created_at, updated_at, fiv_number, avatar_url, operational_status) FROM stdin;
df221aaf-ff7e-4b84-9efa-95fa199b235d	davidePetracca@gmail.com	$argon2id$v=19$m=65536,t=3,p=4$n/Neaw0BQEiplfL+37t3Dg$h5tejqbpJvQ6aMVqbk33LtaVvC6WRMjey0GZ2NDC3zk	\N	sailor	t	f	2026-09-03 09:38:38.146418-04	2026-09-03 09:38:38.146422-04	\N	\N	\N
f9c56b22-73b3-4c69-b7e0-1d43d8c48317	sonoio@gmail.com	$argon2id$v=19$m=65536,t=3,p=4$rFXK2bs3prTWOsc45/yfcw$t19TlYAU+2qpj91DHynMDylfSH6XU+n2scVgS8Jaxtg	f	sailor	t	f	2026-09-04 14:15:13.521411-04	2026-09-04 14:15:13.521413-04	FIV-883920	\N	available
5da8001b-9dc1-413d-8869-a67c1928b7ba	davidemarinaio@gmail.com	$argon2id$v=19$m=65536,t=3,p=4$7H1PKWVMqRUCgPAeAwDgHA$vBgUipqAkqTg2qVv1eKu7XOU531Wt99s4eNOQVjr/Qo	Davide Marinaio	sailor	t	f	2026-09-13 18:48:02.92517-04	2026-09-13 18:48:02.925174-04	FIV-883920	\N	available
6f0c2247-a8f4-4e91-baf1-32e371961898	davidecapitano@gmail.com	$argon2id$v=19$m=65536,t=3,p=4$LiWEkDJmLCWkVArB+N+bsw$Vw1bfQWtMvj61wtClZGfXLVvWJvO5iN2SBb8Mcyo5S0	Davide Capitano	admin	t	f	2026-08-09 09:17:32.520427-04	2026-09-18 16:13:40.791953-04	FIV-884569	/static/avatars/avatar_6f0c2247-a8f4-4e91-baf1-32e371961898_d11f4a47.png	available
\.


--
-- Name: alembic_version alembic_version_pkc; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alembic_version
    ADD CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num);


--
-- Name: club_memberships club_memberships_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.club_memberships
    ADD CONSTRAINT club_memberships_pkey PRIMARY KEY (id);


--
-- Name: clubs clubs_federation_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.clubs
    ADD CONSTRAINT clubs_federation_code_key UNIQUE (federation_code);


--
-- Name: clubs clubs_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.clubs
    ADD CONSTRAINT clubs_name_key UNIQUE (name);


--
-- Name: clubs clubs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.clubs
    ADD CONSTRAINT clubs_pkey PRIMARY KEY (id);


--
-- Name: crew_members crew_members_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.crew_members
    ADD CONSTRAINT crew_members_pkey PRIMARY KEY (id);


--
-- Name: feature_flags feature_flags_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.feature_flags
    ADD CONSTRAINT feature_flags_pkey PRIMARY KEY (key);


--
-- Name: marks marks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.marks
    ADD CONSTRAINT marks_pkey PRIMARY KEY (id);


--
-- Name: notice_board_notices notice_board_notices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_board_notices
    ADD CONSTRAINT notice_board_notices_pkey PRIMARY KEY (id);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);


--
-- Name: ocs_violations ocs_violations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ocs_violations
    ADD CONSTRAINT ocs_violations_pkey PRIMARY KEY (id);


--
-- Name: payment_transactions payment_transactions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_transactions
    ADD CONSTRAINT payment_transactions_pkey PRIMARY KEY (id);


--
-- Name: protest protest_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.protest
    ADD CONSTRAINT protest_pkey PRIMARY KEY (id);


--
-- Name: protests protests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.protests
    ADD CONSTRAINT protests_pkey PRIMARY KEY (id);


--
-- Name: race_results race_results_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.race_results
    ADD CONSTRAINT race_results_pkey PRIMARY KEY (id);


--
-- Name: races races_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.races
    ADD CONSTRAINT races_pkey PRIMARY KEY (id);


--
-- Name: refresh_tokens refresh_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_pkey PRIMARY KEY (id);


--
-- Name: regatta_standings regatta_standings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.regatta_standings
    ADD CONSTRAINT regatta_standings_pkey PRIMARY KEY (id);


--
-- Name: regattas regattas_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.regattas
    ADD CONSTRAINT regattas_code_key UNIQUE (code);


--
-- Name: regattas regattas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.regattas
    ADD CONSTRAINT regattas_pkey PRIMARY KEY (id);


--
-- Name: registrations registrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registrations
    ADD CONSTRAINT registrations_pkey PRIMARY KEY (id);


--
-- Name: start_lines start_lines_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.start_lines
    ADD CONSTRAINT start_lines_pkey PRIMARY KEY (id);


--
-- Name: telemetry_points telemetry_points_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.telemetry_points
    ADD CONSTRAINT telemetry_points_pkey PRIMARY KEY (id);


--
-- Name: user_notification_preferences user_notification_preferences_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_notification_preferences
    ADD CONSTRAINT user_notification_preferences_pkey PRIMARY KEY (id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: ix_clubs_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_clubs_id ON public.clubs USING btree (id);


--
-- Name: ix_crew_members_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_crew_members_email ON public.crew_members USING btree (email);


--
-- Name: ix_crew_members_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_crew_members_id ON public.crew_members USING btree (id);


--
-- Name: ix_crew_members_registration_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_crew_members_registration_id ON public.crew_members USING btree (registration_id);


--
-- Name: ix_crew_members_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_crew_members_user_id ON public.crew_members USING btree (user_id);


--
-- Name: ix_marks_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_marks_id ON public.marks USING btree (id);


--
-- Name: ix_marks_race_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_marks_race_id ON public.marks USING btree (race_id);


--
-- Name: ix_marks_regatta_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_marks_regatta_id ON public.marks USING btree (regatta_id);


--
-- Name: ix_notice_board_notices_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_notice_board_notices_id ON public.notice_board_notices USING btree (id);


--
-- Name: ix_notice_board_notices_notice_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_notice_board_notices_notice_type ON public.notice_board_notices USING btree (notice_type);


--
-- Name: ix_notice_board_notices_published_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_notice_board_notices_published_at ON public.notice_board_notices USING btree (published_at);


--
-- Name: ix_notice_board_notices_regatta_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_notice_board_notices_regatta_id ON public.notice_board_notices USING btree (regatta_id);


--
-- Name: ix_notifications_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_notifications_id ON public.notifications USING btree (id);


--
-- Name: ix_notifications_notice_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_notifications_notice_id ON public.notifications USING btree (notice_id);


--
-- Name: ix_notifications_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_notifications_status ON public.notifications USING btree (status);


--
-- Name: ix_notifications_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_notifications_user_id ON public.notifications USING btree (user_id);


--
-- Name: ix_ocs_violations_race_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_ocs_violations_race_id ON public.ocs_violations USING btree (race_id);


--
-- Name: ix_ocs_violations_registration_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_ocs_violations_registration_id ON public.ocs_violations USING btree (registration_id);


--
-- Name: ix_payment_transactions_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_payment_transactions_id ON public.payment_transactions USING btree (id);


--
-- Name: ix_payment_transactions_registration_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_payment_transactions_registration_id ON public.payment_transactions USING btree (registration_id);


--
-- Name: ix_payment_transactions_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_payment_transactions_status ON public.payment_transactions USING btree (status);


--
-- Name: ix_payment_transactions_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_payment_transactions_user_id ON public.payment_transactions USING btree (user_id);


--
-- Name: ix_protest_regatta_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_protest_regatta_id ON public.protest USING btree (regatta_id);


--
-- Name: ix_protest_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_protest_user_id ON public.protest USING btree (user_id);


--
-- Name: ix_protests_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_protests_id ON public.protests USING btree (id);


--
-- Name: ix_protests_regatta_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_protests_regatta_id ON public.protests USING btree (regatta_id);


--
-- Name: ix_race_results_race_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_race_results_race_id ON public.race_results USING btree (race_id);


--
-- Name: ix_race_results_registration_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_race_results_registration_id ON public.race_results USING btree (registration_id);


--
-- Name: ix_races_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_races_id ON public.races USING btree (id);


--
-- Name: ix_races_regatta_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_races_regatta_id ON public.races USING btree (regatta_id);


--
-- Name: ix_races_scheduled_start; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_races_scheduled_start ON public.races USING btree (scheduled_start);


--
-- Name: ix_refresh_tokens_expires_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_refresh_tokens_expires_at ON public.refresh_tokens USING btree (expires_at);


--
-- Name: ix_refresh_tokens_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_refresh_tokens_user_id ON public.refresh_tokens USING btree (user_id);


--
-- Name: ix_regatta_standings_regatta_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_regatta_standings_regatta_id ON public.regatta_standings USING btree (regatta_id);


--
-- Name: ix_regatta_standings_registration_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_regatta_standings_registration_id ON public.regatta_standings USING btree (registration_id);


--
-- Name: ix_regattas_end_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_regattas_end_date ON public.regattas USING btree (end_date);


--
-- Name: ix_regattas_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_regattas_id ON public.regattas USING btree (id);


--
-- Name: ix_regattas_organizer_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_regattas_organizer_id ON public.regattas USING btree (organizer_id);


--
-- Name: ix_regattas_start_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_regattas_start_date ON public.regattas USING btree (start_date);


--
-- Name: ix_registrations_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_registrations_id ON public.registrations USING btree (id);


--
-- Name: ix_registrations_regatta_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_registrations_regatta_id ON public.registrations USING btree (regatta_id);


--
-- Name: ix_registrations_signature_hash; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_registrations_signature_hash ON public.registrations USING btree (signature_hash);


--
-- Name: ix_registrations_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_registrations_status ON public.registrations USING btree (status);


--
-- Name: ix_registrations_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_registrations_user_id ON public.registrations USING btree (user_id);


--
-- Name: ix_start_lines_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_start_lines_id ON public.start_lines USING btree (id);


--
-- Name: ix_start_lines_race_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_start_lines_race_id ON public.start_lines USING btree (race_id);


--
-- Name: ix_start_lines_start_time; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_start_lines_start_time ON public.start_lines USING btree (start_time);


--
-- Name: ix_telemetry_points_race_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_telemetry_points_race_id ON public.telemetry_points USING btree (race_id);


--
-- Name: ix_telemetry_points_registration_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_telemetry_points_registration_id ON public.telemetry_points USING btree (registration_id);


--
-- Name: ix_telemetry_points_timestamp; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_telemetry_points_timestamp ON public.telemetry_points USING btree ("timestamp");


--
-- Name: ix_user_notification_preferences_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX ix_user_notification_preferences_user_id ON public.user_notification_preferences USING btree (user_id);


--
-- Name: ix_users_email; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX ix_users_email ON public.users USING btree (email);


--
-- Name: ix_users_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_users_id ON public.users USING btree (id);


--
-- Name: ix_users_role; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_users_role ON public.users USING btree (role);


--
-- Name: club_memberships club_memberships_club_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.club_memberships
    ADD CONSTRAINT club_memberships_club_id_fkey FOREIGN KEY (club_id) REFERENCES public.clubs(id);


--
-- Name: club_memberships club_memberships_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.club_memberships
    ADD CONSTRAINT club_memberships_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: crew_members crew_members_registration_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.crew_members
    ADD CONSTRAINT crew_members_registration_id_fkey FOREIGN KEY (registration_id) REFERENCES public.registrations(id);


--
-- Name: crew_members crew_members_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.crew_members
    ADD CONSTRAINT crew_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: feature_flags feature_flags_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.feature_flags
    ADD CONSTRAINT feature_flags_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id);


--
-- Name: marks marks_race_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.marks
    ADD CONSTRAINT marks_race_id_fkey FOREIGN KEY (race_id) REFERENCES public.races(id);


--
-- Name: marks marks_regatta_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.marks
    ADD CONSTRAINT marks_regatta_id_fkey FOREIGN KEY (regatta_id) REFERENCES public.regattas(id);


--
-- Name: notice_board_notices notice_board_notices_published_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_board_notices
    ADD CONSTRAINT notice_board_notices_published_by_fkey FOREIGN KEY (published_by) REFERENCES public.users(id);


--
-- Name: notice_board_notices notice_board_notices_regatta_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_board_notices
    ADD CONSTRAINT notice_board_notices_regatta_id_fkey FOREIGN KEY (regatta_id) REFERENCES public.regattas(id);


--
-- Name: notifications notifications_notice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_notice_id_fkey FOREIGN KEY (notice_id) REFERENCES public.notice_board_notices(id);


--
-- Name: notifications notifications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: ocs_violations ocs_violations_race_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ocs_violations
    ADD CONSTRAINT ocs_violations_race_id_fkey FOREIGN KEY (race_id) REFERENCES public.races(id);


--
-- Name: ocs_violations ocs_violations_registration_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ocs_violations
    ADD CONSTRAINT ocs_violations_registration_id_fkey FOREIGN KEY (registration_id) REFERENCES public.registrations(id);


--
-- Name: payment_transactions payment_transactions_registration_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_transactions
    ADD CONSTRAINT payment_transactions_registration_id_fkey FOREIGN KEY (registration_id) REFERENCES public.registrations(id);


--
-- Name: payment_transactions payment_transactions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_transactions
    ADD CONSTRAINT payment_transactions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: protests protests_protestee_registration_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.protests
    ADD CONSTRAINT protests_protestee_registration_id_fkey FOREIGN KEY (protestee_registration_id) REFERENCES public.registrations(id);


--
-- Name: protests protests_protestor_registration_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.protests
    ADD CONSTRAINT protests_protestor_registration_id_fkey FOREIGN KEY (protestor_registration_id) REFERENCES public.registrations(id);


--
-- Name: protests protests_race_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.protests
    ADD CONSTRAINT protests_race_id_fkey FOREIGN KEY (race_id) REFERENCES public.races(id);


--
-- Name: protests protests_regatta_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.protests
    ADD CONSTRAINT protests_regatta_id_fkey FOREIGN KEY (regatta_id) REFERENCES public.regattas(id);


--
-- Name: race_results race_results_race_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.race_results
    ADD CONSTRAINT race_results_race_id_fkey FOREIGN KEY (race_id) REFERENCES public.races(id);


--
-- Name: race_results race_results_registration_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.race_results
    ADD CONSTRAINT race_results_registration_id_fkey FOREIGN KEY (registration_id) REFERENCES public.registrations(id);


--
-- Name: races races_regatta_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.races
    ADD CONSTRAINT races_regatta_id_fkey FOREIGN KEY (regatta_id) REFERENCES public.regattas(id);


--
-- Name: refresh_tokens refresh_tokens_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: regatta_standings regatta_standings_regatta_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.regatta_standings
    ADD CONSTRAINT regatta_standings_regatta_id_fkey FOREIGN KEY (regatta_id) REFERENCES public.regattas(id);


--
-- Name: regatta_standings regatta_standings_registration_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.regatta_standings
    ADD CONSTRAINT regatta_standings_registration_id_fkey FOREIGN KEY (registration_id) REFERENCES public.registrations(id);


--
-- Name: regattas regattas_organizer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.regattas
    ADD CONSTRAINT regattas_organizer_id_fkey FOREIGN KEY (organizer_id) REFERENCES public.clubs(id);


--
-- Name: registrations registrations_regatta_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registrations
    ADD CONSTRAINT registrations_regatta_id_fkey FOREIGN KEY (regatta_id) REFERENCES public.regattas(id);


--
-- Name: registrations registrations_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registrations
    ADD CONSTRAINT registrations_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: start_lines start_lines_race_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.start_lines
    ADD CONSTRAINT start_lines_race_id_fkey FOREIGN KEY (race_id) REFERENCES public.races(id);


--
-- Name: telemetry_points telemetry_points_race_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.telemetry_points
    ADD CONSTRAINT telemetry_points_race_id_fkey FOREIGN KEY (race_id) REFERENCES public.races(id);


--
-- Name: telemetry_points telemetry_points_registration_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.telemetry_points
    ADD CONSTRAINT telemetry_points_registration_id_fkey FOREIGN KEY (registration_id) REFERENCES public.registrations(id);


--
-- Name: user_notification_preferences user_notification_preferences_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_notification_preferences
    ADD CONSTRAINT user_notification_preferences_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- PostgreSQL database dump complete
--

\unrestrict bLiZGCtO1BURBpdmSIvUgJofL1QjoY725TFJlVMQxHdm8dOeMrE0bBgKF9zfQbr

