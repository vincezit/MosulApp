// Offline role and upgrade checks for the exact SQL shipped to the dashboard.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const sql = await readFile(new URL('./harden_security_prelaunch.sql', import.meta.url), 'utf8');
const identityCheck = await readFile(new URL('./check_community_identities.sql', import.meta.url), 'utf8');
async function identitySummary() {
    const results = await db.exec(identityCheck);
    return results.find(result => result.fields?.some(field => field.name === 'key_type')).rows;
}
const preflight = await readFile(new URL('./check_jury_upgrade.sql', import.meta.url), 'utf8');
const ids = [1, 2, 3, 4, 5].map(n => '10000000-0000-0000-0000-' + String(n).padStart(12, '0'));
const keys = ['a', 'b', 'c', 'd', 'e'].map(c => c.repeat(64));
const secrets = ['one', 'two', 'three', 'four', 'five'].map(s => 'fixture-' + s);
let db;

async function login(index, metadataIndex = index, secret = secrets[metadataIndex]) {
    await db.exec('RESET ROLE');
    await db.query("SELECT set_config('request.jwt.claims', $1, false)", [JSON.stringify({
        sub: ids[index], user_metadata: { pubkey: keys[metadataIndex], claim_secret: secret }
    })]);
    await db.exec('SET ROLE authenticated');
}

async function admin() {
    await db.exec("RESET ROLE; SELECT set_config('request.jwt.claims','{}',false)");
}

async function rows(statement, params = []) {
    return (await db.query(statement, params)).rows;
}

async function register(index, name) {
    await login(index);
    const status = await rows('SELECT request_community_membership($1) AS status',[keys[index]]);
    if (status[0].status === 'pending') {
        await admin();
        await rows("UPDATE community_memberships SET status='approved' WHERE pubkey=$1",[keys[index]]);
        await login(index);
    }
    return rows('UPDATE profiles SET name=$2, stats_payload=$3 WHERE pubkey=$1 RETURNING pubkey',
        [keys[index], name, JSON.stringify({name,level:2,user1RM:{test:125},gym_avatar_state:{private:true}})]);
}

async function createDatabase() {
    db = await PGlite.create({ extensions: { pgcrypto } });
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
        CREATE TABLE auth.users(id uuid PRIMARY KEY, raw_user_meta_data jsonb);
        CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
            SELECT coalesce(nullif(current_setting('request.jwt.claims', true), ''),'{}')::jsonb $$;
        CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT (auth.jwt()->>'sub')::uuid $$;
        GRANT USAGE ON SCHEMA auth,public TO anon,authenticated;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon,authenticated;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon,authenticated;
        CREATE PUBLICATION supabase_realtime;`);
    for (const id of ids) await db.query('INSERT INTO auth.users(id) VALUES ($1)', [id]);
}

async function run() {
    await db.exec(sql);
    const check = await readFile(new URL('./check_mosul_deployment.sql', import.meta.url), 'utf8');
    const baseline = await rows(check);
    assert.equal(baseline.length, 13);
    assert.deepEqual(baseline.filter(r => r.status === 'REVIEW'), []);
    await db.exec('BEGIN; ALTER TABLE public.profiles DISABLE ROW LEVEL SECURITY');
    assert.deepEqual((await rows(check)).filter(r => r.status === 'REVIEW').map(r => r.object_name), ['profiles']);
    await db.exec('ROLLBACK');
    const publications = await rows("SELECT tablename FROM pg_publication_tables WHERE pubname='supabase_realtime'");
    assert.deepEqual(publications, [{ tablename: 'friend_requests' }]);
    assert.deepEqual(await rows(`SELECT count(*)::int AS n FROM pg_tables WHERE schemaname = 'public'
        AND rowsecurity AND tablename IN ('profiles','league_standings','friend_requests','user_blocks',
            'route_efforts','community_routes','community_exercises')`), [{ n: 7 }]);
    for (let i = 0; i < 3; i++) assert.equal((await register(i,['Alice','Bob','Cora'][i]))[0].pubkey, keys[i]);
    await register(0, 'Alice');
    const month = (await rows("SELECT to_char(now() AT TIME ZONE 'UTC','YYYY-MM') AS id"))[0].id;
    await db.query(`INSERT INTO league_standings(pubkey,month_id,user_name,points) VALUES ($1,$2,'Alice',100)`, [keys[0],month]);
    await db.query("UPDATE profiles SET gym_id='alpha',gym_name='Fixture Gym' WHERE pubkey=$1", [keys[0]]);
    await login(2);
    assert.deepEqual(await rows('SELECT name FROM profiles ORDER BY name'), [{ name:'Cora' }]);
    const masked = await rows('SELECT * FROM get_masked_profiles($1)',[keys[2]]);
    assert.equal(masked.length,3);
    const stranger = masked.find(p => p.pubkey === keys[0]);
    assert.equal(stranger.name,'Anonymous Lifter');
    assert.deepEqual(Object.keys(stranger.stats_payload).sort(), ['currentMonth','leagueTier','level','monthlyPowerScore','powerScore']);
    assert.equal(stranger.gym_id,null);
    assert.deepEqual(await rows('SELECT user_name FROM league_standings'), []);
    assert.deepEqual(await rows('SELECT user_name,points FROM get_masked_league_standings($1,$2)', [keys[2],month]),
        [{ user_name: 'Anonymous Lifter', points: 100 }]);
    assert.deepEqual(await rows('SELECT * FROM search_masked_profiles($1,$2)', [keys[2],'Alice']), []);
    assert.equal((await rows('SELECT pubkey FROM search_masked_profiles($1,$2)', [keys[2],keys[0]]))[0].pubkey,keys[0]);
    const simulated = '0'.repeat(63) + '1';
    await admin();
    await db.query("INSERT INTO profiles(id,pubkey,name,is_gym_visible) VALUES(gen_random_uuid(),$1,'Fixture Rival',false)", [simulated]);
    await login(2);
    assert.deepEqual(await rows('SELECT name FROM search_masked_profiles($1,$2)', [keys[2],simulated]), [{ name:'Anonymous Lifter' }]);
    await login(0);
    await db.query("UPDATE profiles SET is_gym_visible=true WHERE pubkey=$1", [keys[0]]);
    await login(2);
    assert.deepEqual(await rows('SELECT name,gym_id FROM search_masked_profiles($1,$2)', [keys[2],keys[0]]), [{name:'Alice',gym_id:null}]);
    await db.query("UPDATE profiles SET gym_id='alpha',is_gym_visible=true WHERE pubkey=$1", [keys[2]]);
    assert.deepEqual(await rows('SELECT name,gym_id FROM search_masked_profiles($1,$2,$3)', [keys[2],keys[0],'alpha']), [{name:'Alice',gym_id:'alpha'}]);
    await login(0);
    await db.query('UPDATE profiles SET is_gym_visible=false,gym_id=NULL,gym_name=NULL WHERE pubkey=$1', [keys[0]]);
    await login(2);
    await assert.rejects(rows('SELECT * FROM get_masked_profiles($1)',[keys[0]]));
    await db.exec('RESET ROLE; SET ROLE anon');
    await assert.rejects(rows('SELECT name FROM profiles'));
    await assert.rejects(rows('SELECT user_name FROM league_standings'));
    await assert.rejects(rows('SELECT * FROM get_masked_profiles($1)',[keys[2]]));
    assert.deepEqual(await rows(`SELECT has_function_privilege(current_user,
        'cast_exercise_jury_vote(text,text,numeric,numeric,numeric,jsonb)','execute') AS vote`), [{ vote: false }]);
    await login(0);
    await db.query("INSERT INTO friend_requests(sender_pubkey,receiver_pubkey,status) VALUES ($1,$2,'pending')",[keys[0],keys[1]]);
    await login(1);
    assert.equal((await rows('SELECT name FROM search_masked_profiles($1,$2)', [keys[1],keys[0]]))[0].name,'Alice');
    assert.deepEqual(await rows('SELECT name FROM profiles WHERE pubkey = $1',[keys[0]]),[]);
    await db.query("UPDATE friend_requests SET status='accepted' WHERE sender_pubkey=$1",[keys[0]]);
    assert.equal((await rows('SELECT name FROM profiles WHERE pubkey=$1',[keys[0]]))[0].name,'Alice');
    await assert.rejects(rows('SELECT gym_id FROM profiles'));
    assert.deepEqual(await rows('SELECT user_name FROM get_masked_league_standings($1,$2)', [keys[1],month]), [{ user_name: 'Alice' }]);
    await db.query('INSERT INTO user_blocks(blocker_pubkey,blocked_pubkey) VALUES($1,$2)', [keys[1],keys[0]]);
    await login(0);
    assert.deepEqual(await rows('SELECT * FROM search_masked_profiles($1,$2)',[keys[0],keys[1]]),[]);
    assert.deepEqual(await rows('SELECT name FROM profiles WHERE pubkey=$1',[keys[1]]),[]);
    await login(1);
    assert.deepEqual(await rows('SELECT pubkey FROM get_masked_league_standings($1,$2)', [keys[1],month]), []);
    await db.query("UPDATE friend_requests SET status='declined' WHERE sender_pubkey=$1",[keys[0]]);
    await login(0);
    await assert.rejects(rows("UPDATE friend_requests SET status='pending' WHERE sender_pubkey=$1",[keys[0]]));
    await db.query('DELETE FROM friend_requests WHERE sender_pubkey=$1',[keys[0]]);
    await assert.rejects(rows("INSERT INTO friend_requests(sender_pubkey,receiver_pubkey,status) VALUES($1,$2,'pending')",[keys[0],keys[1]]));
    await login(3,4);
    assert.equal((await rows('SELECT is_pubkey_owner($1) AS owned',[keys[4]]))[0].owned,false);
    await assert.rejects(rows("INSERT INTO friend_requests(sender_pubkey,receiver_pubkey,status) VALUES($1,$2,'pending')",[keys[4],keys[0]]));
    await login(0);
    await db.query(`INSERT INTO community_exercises(id,name,submitted_by,voters,voter_calibrations)
        VALUES('fixture','Fixture lift',$1,ARRAY[$1],$2)`,[keys[0],JSON.stringify([{voter:'spurious'},{voter:'another'}])]);
    let proposal = (await rows("SELECT * FROM community_exercises WHERE id='fixture'"))[0];
    assert.deepEqual(proposal.voter_calibrations.map(c => c.voter),[keys[0]]);
    await login(2);
    await db.query("SELECT cast_exercise_jury_vote('fixture','approve')");
    await db.query("SELECT cast_exercise_jury_vote('fixture','approve')");
    proposal = (await rows("SELECT * FROM community_exercises WHERE id='fixture'"))[0];
    assert.equal(proposal.approvals,2);
    const route = (await rows(`INSERT INTO community_routes(creator_id,name,distance_meters,encoded_polyline,
        start_lat,start_lng,end_lat,end_lng) VALUES ($1,'Fixture route',500,'fixture',1,2,3,4) RETURNING id`, [keys[2]]))[0];
    await db.query(`INSERT INTO route_efforts(route_id,user_id,elapsed_seconds,moving_seconds,avg_pace_seconds)
        VALUES ($1,$2,100,100,200)`, [route.id,keys[2]]);
    await db.query(`INSERT INTO league_standings(pubkey,month_id,user_name) VALUES($1,$2,'Cora')`, [keys[2],month]);
    await db.query('INSERT INTO user_blocks(blocker_pubkey,blocked_pubkey) VALUES($1,$2)', [keys[2],keys[1]]);
    await db.query("INSERT INTO friend_requests(sender_pubkey,receiver_pubkey,status) VALUES($1,$2,'pending')", [keys[2],keys[0]]);
    await admin();
    await db.exec(`CREATE TABLE auth.delete_test_hold(id uuid REFERENCES auth.users(id));`);
    await db.query('INSERT INTO auth.delete_test_hold VALUES($1)',[ids[2]]);
    await login(2);
    await assert.rejects(rows("SELECT delete_my_cloud_account('')"));
    assert.equal((await rows('SELECT name FROM profiles WHERE pubkey=$1',[keys[2]]))[0].name,'Cora');
    await admin();
    await db.exec('DROP TABLE auth.delete_test_hold');
    await login(2);
    assert.equal((await rows("SELECT delete_my_cloud_account('') AS ok"))[0].ok,true);
    assert.equal((await rows('SELECT delete_my_cloud_account($1) AS ok',[keys[2]]))[0].ok,true);
    await assert.rejects(register(2,'Cora'));
    await admin();
    assert.deepEqual(await rows('SELECT id FROM auth.users WHERE id=$1',[ids[2]]),[]);
    assert.deepEqual(await rows('SELECT pubkey FROM private.profile_credentials WHERE pubkey=$1',[keys[2]]),[]);
    assert.deepEqual(await rows('SELECT private.has_social_records($1) AS remaining', [keys[2]]), [{ remaining: false }]);
    assert.deepEqual(await rows('SELECT id FROM route_efforts WHERE route_id=$1', [route.id]), []);
    assert.ok(!JSON.stringify((await rows("SELECT * FROM community_exercises WHERE id='fixture'"))[0]).includes(keys[2]));
    // Reinstalling older entry points must never restore broad policies.
    for(const f of ['create_league_standings','fix_online_sync_rls','migrate_profiles_rival_points','create_community_exercises','create_community_routes','secure_masked_profiles'])
        await db.exec(await readFile(new URL('./'+f+'.sql',import.meta.url),'utf8'));
    await db.exec(sql);
    await login(3,0);
    assert.equal((await rows('SELECT is_pubkey_owner($1) AS ok',[keys[0]]))[0].ok,true);
    await db.query('UPDATE profiles SET id=$1 WHERE pubkey=$2',[ids[3],keys[0]]);
    await login(3,0,'incorrect');
    assert.equal((await rows('SELECT is_pubkey_owner($1) AS ok',[keys[1]]))[0].ok,false);
    await admin();
    await db.exec('CREATE POLICY unexpected ON profiles FOR SELECT USING (true)');
    await assert.rejects(db.exec(sql), /unexpected policy/i);
    await db.exec('ROLLBACK; DROP POLICY unexpected ON profiles');
}

async function runLegacyUpgrade() {
    // Reproduce the legacy schema shape, including its profile-update trigger,
    // a column grant, stale visibility policies, and a published raw profile.
    await db.exec(`CREATE TABLE profiles(id uuid PRIMARY KEY, pubkey text, name text,
            stats_payload jsonb, claim_secret_hash text);
        CREATE TABLE friend_requests(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sender_pubkey text NOT NULL,
            receiver_pubkey text NOT NULL, status text DEFAULT 'pending', created_at timestamptz DEFAULT now());
        ALTER PUBLICATION supabase_realtime ADD TABLE profiles;
        GRANT SELECT (claim_secret_hash) ON profiles TO anon;
        CREATE POLICY "Public profiles are viewable by everyone" ON profiles FOR SELECT USING (true);
        CREATE FUNCTION public.legacy_profile_update() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN NEW.claim_secret_hash := NULL; RETURN NEW; END $$;
        CREATE TRIGGER trg_bind_profile_claim_secret BEFORE UPDATE ON profiles
            FOR EACH ROW EXECUTE FUNCTION public.legacy_profile_update();`);
    const currentMonth = (await rows("SELECT to_char(now() AT TIME ZONE 'UTC','YYYY-MM') AS id"))[0].id;
    await db.query(`INSERT INTO profiles VALUES ($1,$2,'Legacy account',$3,md5($4))`,
        [ids[0],keys[0].toUpperCase(),JSON.stringify({level:6,leagueTier:'Gold',currentMonth:{monthId:currentMonth,powerScore:85}}),secrets[0]]);
    await db.query('UPDATE auth.users SET raw_user_meta_data=$2 WHERE id=$1',
        [ids[1],JSON.stringify({ pubkey:keys[0],claim_secret:secrets[0] })]);
    await db.query("INSERT INTO profiles VALUES ($1,$2,'Another account',NULL,NULL)", [ids[2],keys[2]]);
    await db.query('UPDATE auth.users SET raw_user_meta_data=$2 WHERE id=$1',
        [ids[2],JSON.stringify({ pubkey:keys[2],claim_secret:secrets[2] })]);

    // A legacy schema with counts and a voter list but no calibration column.
    const exercises = sql.slice(sql.indexOf('CREATE TABLE IF NOT EXISTS public.community_exercises'),
        sql.indexOf('-- 2. Anti-Duplicate Enforcer'));
    await db.exec(exercises + 'ALTER TABLE community_exercises DROP COLUMN voter_calibrations');
    await db.query(`INSERT INTO community_exercises(id,name,submitted_by,voters,approvals,rejections) VALUES
        ('recoverable','Author only',$1,ARRAY[$1,$2],1,1),
        ('unknown','Missing approvals',$1,ARRAY[$1,$2],2,0)`,[keys[0],keys[2]]);
    const report = await rows(preflight);
    assert.deepEqual(report.map(row => row.auto_repair), [false,true]);
    assert.deepEqual(report[0].issues, ['approval_count','missing_author']);
    assert.ok(!JSON.stringify(report).includes(keys[0]));
    assert.equal(report[0].migration_action, 'preserve_and_hold');
    await db.query("UPDATE community_exercises SET voters=ARRAY[$1,$1] WHERE id='unknown'", [keys[0]]);
    assert.equal((await rows(preflight))[0].migration_action, 'review');
    await assert.rejects(db.exec(sql), /inconsistent jury calibration.*check_jury_upgrade/i);
    await db.exec('ROLLBACK');
    await db.query("UPDATE community_exercises SET voters=ARRAY[$1,$2] WHERE id='unknown'", [keys[0],keys[2]]);
    assert.deepEqual(await rows(preflight), report);

    await db.query('INSERT INTO profiles(id,pubkey) VALUES($1,$2)', [ids[4],keys[0]]);
    await assert.rejects(db.exec(sql), /duplicate profile keys/i);
    await db.exec('ROLLBACK');
    await db.query('DELETE FROM profiles WHERE id=$1', [ids[4]]);
    await db.query('INSERT INTO friend_requests(sender_pubkey,receiver_pubkey) VALUES($1,$2)', [keys[0],keys[4]]);
    const missing = await identitySummary();
    assert.deepEqual(missing, [{source:'public.friend_requests.receiver_pubkey', key_type:'missing_profile_key',
        references_found:1,distinct_keys:1}]);
    await assert.rejects(db.exec(sql), /orphaned community identities.*friend_requests.receiver_pubkey=1/i);
    await db.exec('ROLLBACK');
    assert.equal((await rows('SELECT claim_secret_hash=md5($2) AS preserved FROM profiles WHERE id=$1',
        [ids[0],secrets[0]]))[0].preserved, true);
    await db.query('DELETE FROM friend_requests WHERE receiver_pubkey=$1', [keys[4]]);
    await db.exec(sql);
    assert.deepEqual((await rows(preflight)).map(r => r.migration_action), ['held']);
    assert.deepEqual(await identitySummary(), []);
    const repaired = (await rows("SELECT * FROM community_exercises WHERE id='recoverable'"))[0];
    assert.deepEqual(repaired.voter_calibrations.map(c => c.voter), [keys[0]]);
    assert.deepEqual([repaired.approvals,repaired.rejections,repaired.voters], [1,1,[keys[0],keys[2]]]);
    // Exercise every ownership diagnostic without changing the saved fixture.
    await db.exec('BEGIN; ALTER TABLE community_exercises DISABLE TRIGGER USER');
    await db.query(`UPDATE community_exercises SET approvals=3,voter_calibrations=$1
        WHERE id='recoverable'`, [JSON.stringify([{voter:keys[0]}, {voter:keys[0]}, {voter:keys[4], extra:true}])]);
    const ambiguous = (await rows(preflight)).find(r => r.migration_action === 'review');
    assert.equal(ambiguous.auto_repair, false);
    assert.deepEqual(ambiguous.issues, ['unexpected_fields','unknown_voter','duplicate_voter']);
    await db.exec('ROLLBACK');
    const upgraded = (await rows('SELECT pubkey,claim_secret_hash,level,league_tier,power_score,updated_at FROM profiles WHERE id=$1', [ids[0]]))[0];
    assert.deepEqual({ ...upgraded, updated_at: null }, {
        pubkey:keys[0],claim_secret_hash:null,level:6,league_tier:'Gold',power_score:85,updated_at:null
    });
    assert.deepEqual(await rows('SELECT hash_alg,secret_hash=md5($2) AS copied FROM private.profile_credentials WHERE pubkey=$1',
        [keys[0],secrets[0]]), [{ hash_alg:'md5', copied:true }]);
    assert.deepEqual(await rows("SELECT tablename FROM pg_publication_tables WHERE pubname='supabase_realtime'"), [{ tablename:'friend_requests' }]);
    await db.exec(sql);
    assert.deepEqual((await rows('SELECT updated_at FROM profiles WHERE id=$1', [ids[0]]))[0].updated_at, upgraded.updated_at);
    assert.deepEqual(await rows("SELECT DISTINCT status FROM community_memberships"), [{status:'pending'}]);
    await db.exec("UPDATE community_memberships SET status='approved'");
    await login(3,0,'incorrect-fixture');
    assert.deepEqual(await rows('SELECT is_pubkey_owner($1) AS ok', [keys[0]]), [{ ok:false }]);
    await login(3,0);
    assert.deepEqual(await rows('UPDATE profiles SET id=$1 WHERE pubkey=$2 RETURNING pubkey', [ids[3],keys[0]]), [{ pubkey:keys[0] }]);
    await admin();
    assert.deepEqual(await rows('SELECT hash_alg FROM private.profile_credentials WHERE pubkey=$1', [keys[0]]), [{ hash_alg:'sha256' }]);
    await login(3,0);
    assert.deepEqual(await rows("SELECT delete_my_cloud_account('') AS ok"), [{ ok:true }]);
    await admin();
    assert.deepEqual(await rows('SELECT id FROM auth.users ORDER BY id'), [{id:ids[2]},{id:ids[4]}]);
    assert.deepEqual(await rows('SELECT private.has_social_records($1) AS records', [keys[0]]), [{records:false}]);
    await login(4,2);
    assert.deepEqual(await rows('SELECT is_pubkey_owner($1) AS ok', [keys[2]]), [{ok:true}]);
}

async function runJuryUpgrade() {
    await db.exec(sql);
    for (let i=0; i<4; i++) await register(i,'User '+i);
    await admin();
    await db.exec('ALTER TABLE community_exercises DISABLE TRIGGER USER');
    // Reproduce the ten reported groups, including missing author samples.
    for (const [status, approvals, rejects, count, includeAuthor, copies] of [
        ['certified',3,0,1,false,5], ['pending',2,0,1,true,4],
        ['pending',2,0,1,false,4], ['certified',3,0,0,false,2],
        ['pending',2,0,0,false,2], ['certified',2,0,0,false,1],
        ['certified',3,0,2,false,1], ['pending',1,0,0,false,3],
        ['pending',1,1,0,false,2], ['pending',1,2,0,false,1]
    ]) {
        const author = approvals===2 && count===0 ? 'anonymous' : keys[0];
        const voters = keys.slice(0, approvals+rejects);
        const samples = voters.slice(includeAuthor ? 0 : 1).slice(0,count).map(voter => ({ voter, scalar:0.6 }));
        for (let i=0; i<copies; i++) {
            const id = [status,approvals,rejects,count,includeAuthor,i].join('-');
            await db.query(`INSERT INTO community_exercises(id,name,status,approvals,rejections,submitted_by,voters,voter_calibrations)
                VALUES($1,$1,$2,$3,$4,$5,$6,$7)`, [id,status,approvals,rejects,author,voters,JSON.stringify(samples)]);
        }
    }
    const before = await rows('SELECT * FROM community_exercises ORDER BY id');
    const summary = await rows(preflight);
    assert.equal(summary.length,10);
    await db.query("UPDATE community_exercises SET voters=ARRAY[$1,$2,'peer','peer'] WHERE id=$3",
        [ids[1], keys[0].toUpperCase(),before[0].id]);
    const juryMissing = await identitySummary();
    assert.deepEqual(juryMissing.map(r => [r.source,r.key_type,r.references_found,r.distinct_keys]), [
        ['public.community_exercises.voters','matches_profile_uuid',1,1],
        ['public.community_exercises.voters','placeholder',2,1]
    ]);
    await db.query('UPDATE community_exercises SET voters=$1 WHERE id=$2',[before[0].voters,before[0].id]);
    await db.exec('ALTER TABLE community_exercises ENABLE TRIGGER USER');
    assert.ok(summary.every(r => r.migration_action === (r.auto_repair ? 'recover_author' : 'preserve_and_hold')));
    await db.exec(sql);
    await db.exec(sql);
    const after = await rows('SELECT * FROM community_exercises ORDER BY id');
    assert.equal(after.filter(r => r.jury_history_incomplete).length,19);
    for (const [i,row] of after.entries()) {
        if (row.approvals === 1) assert.deepEqual(row.voter_calibrations.map(c => c.voter),[keys[0]]);
        else assert.deepEqual(row,{ ...before[i], jury_history_incomplete:true });
    }
    const held = after.find(r => r.status === 'pending' && r.jury_history_incomplete && r.submitted_by === keys[0]);
    await login(3);
    assert.equal((await rows("SELECT cast_exercise_jury_vote($1,'approve') AS result",[held.id]))[0].result.error,'jury_history_incomplete');
    await login(0);
    await assert.rejects(rows('UPDATE community_exercises SET jury_history_incomplete=false WHERE id=$1',[held.id]),/requires review/);
    await login(1);
    assert.equal((await rows('SELECT delete_my_cloud_account($1) AS ok',[keys[1]]))[0].ok,true);
    await admin();
    await db.exec(sql);
    assert.equal((await rows('SELECT count(*)::int AS n FROM community_exercises WHERE jury_history_incomplete'))[0].n,19);
    console.log('PASS all 25 legacy jury records, hold enforcement, account removal and rerun');
}

async function testMembership() {
    await db.exec(sql);
    const request = async (index = 0) => (await rows('SELECT request_community_membership($1) AS status',[keys[index]]))[0].status;
    await login(0);
    assert.equal(await request(), 'pending');
    await assert.rejects(rows("UPDATE community_memberships SET status='approved'"));
    await assert.rejects(rows('SELECT * FROM community_memberships'));
    await assert.rejects(request(1));
    await admin();
    assert.deepEqual(await rows('SELECT name,stats_payload FROM profiles'), [{ name:'Lifter', stats_payload:{} }]);
    await register(1, 'Second member');
    assert.deepEqual(await rows('SELECT pubkey FROM get_masked_profiles($1)',[keys[1]]),[{pubkey:keys[1]}]);
    await admin();
    await db.exec("SET ROLE anon");
    for (const table of ['community_routes','route_efforts','community_exercises','community_memberships']) {
        await assert.rejects(rows('SELECT * FROM '+table));
    }
    await assert.rejects(request());
    for (const state of ['pending','approved','suspended','rejected']) {
        await admin();
        await rows('UPDATE community_memberships SET status=$1 WHERE pubkey=$2',[state,keys[0]]);
        if (state === 'suspended') await db.exec(sql);
        await login(0);
        assert.equal(await request(), state);
        if (state === 'approved') {
            assert.equal((await rows('SELECT * FROM get_masked_profiles($1)',[keys[0]])).length,2);
            await rows("INSERT INTO community_exercises(id,name,submitted_by,voters) VALUES ('test1','Test lift',$1,ARRAY[$1])",[keys[0]]);
            assert.equal((await rows('SELECT * FROM community_exercises')).length,1);
            continue;
        }
        for (const table of ['profiles','friend_requests','community_exercises','community_routes','route_efforts','league_standings','user_blocks']) {
            assert.deepEqual(await rows('SELECT 1 FROM '+table),[]);
        }
        assert.deepEqual(await rows("UPDATE profiles SET name='hidden' RETURNING pubkey"),[]);
        await assert.rejects(rows('SELECT * FROM get_masked_profiles($1)',[keys[0]]),/Approval required/);
        await assert.rejects(rows("SELECT * FROM get_masked_league_standings($1,'2026-12')",[keys[0]]),/Approval required/);
        await assert.rejects(rows("SELECT cast_exercise_jury_vote('test1','approve')"),/Unauthorized voter/);
        await assert.rejects(rows("INSERT INTO friend_requests(sender_pubkey,receiver_pubkey) VALUES ($1,$2)",[keys[0],keys[1]]));
    }
    await login(2,0,'incorrect');
    await assert.rejects(request());
    await login(0);
    assert.equal((await rows('SELECT delete_my_cloud_account($1) AS ok',[keys[0]]))[0].ok,true);
    await login(3);
    assert.equal(await request(3),'pending');
    assert.equal((await rows('SELECT delete_my_cloud_account($1) AS ok',[keys[3]]))[0].ok,true);
    await admin();
    assert.deepEqual(await rows('SELECT pubkey FROM community_memberships'),[{pubkey:keys[1]}]);
    console.log('PASS membership review, access transitions, rerun and deletion');
}

try {
    await createDatabase();
    await testMembership();
    await db.close();
    await createDatabase();
    await run();
    await db.close();
    await createDatabase();
    await runLegacyUpgrade();
    await db.close();
    await createDatabase();
    await runJuryUpgrade();
    console.log('PASS PostgreSQL role, migration, privacy, jury and account deletion checks');
} finally { await db?.close(); }
