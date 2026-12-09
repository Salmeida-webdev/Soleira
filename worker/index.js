const ALLOWED_ORIGINS = new Set([
  "https://soleira-l15i.netlify.app"
]);
const DEV_ORIGINS = new Set(["http://localhost:4173", "http://127.0.0.1:4173", "http://localhost:8000", "http://127.0.0.1:8000", "http://localhost:5500", "http://127.0.0.1:5500", "http://localhost:5173", "http://127.0.0.1:5173"]);
let schemaReady;

const EVENTS = [
  { id: "evt-mare", slug: "mare", codePrefix: "MAR", name: "Maré de Dentro", category: "Música ao vivo", date: "2026-12-19", time: "17:30", venue: "Praia de Cabo Branco", city: "João Pessoa · PB", capacity: 24, image: "festival.webp", tag: "MÚSICA", description: "Uma noite de música brasileira, brisa do mar e encontros na areia." },
  { id: "evt-nexo", slug: "nexo", codePrefix: "NEX", name: "Nexo — Ideias em Movimento", category: "Tecnologia & negócios", date: "2027-01-14", time: "08:30", venue: "Centro Cultural Estação", city: "Recife · PE", capacity: 22, image: "summit.webp", tag: "ENCONTRO", description: "Conversas práticas sobre tecnologia, criatividade e o futuro do trabalho." },
  { id: "evt-quintal", slug: "quintal", codePrefix: "QUI", name: "Mesa de Quintal", category: "Gastronomia", date: "2027-01-20", time: "11:00", venue: "Mercado da Praça", city: "João Pessoa · PB", capacity: 20, image: "sabores.webp", tag: "GASTRONOMIA", description: "Sabores da nossa terra reunidos em uma feira para provar sem pressa." },
  { id: "evt-pulso", slug: "pulso", codePrefix: "PUL", name: "Pulso da Cidade 5K", category: "Esporte & bem-estar", date: "2027-01-31", time: "06:00", venue: "Parque da Lagoa", city: "João Pessoa · PB", capacity: 24, image: "corrida.webp", tag: "CORRIDA", description: "Uma corrida leve, aberta a todos os ritmos e feita para celebrar a cidade." },
  { id: "evt-ciranda", slug: "ciranda", codePrefix: "CIR", name: "Ciranda de Ideias", category: "Arte & design", date: "2027-02-07", time: "10:00", venue: "Casa Criativa do Centro", city: "Campina Grande · PB", capacity: 18, image: "criativa.webp", tag: "FEIRA CRIATIVA", description: "Arte independente, livros, cerâmica e gente que faz com as próprias mãos." },
  { id: "evt-folhas", slug: "folhas", codePrefix: "FOL", name: "Entre Folhas", category: "Bem-estar", date: "2027-02-14", time: "07:30", venue: "Jardim Botânico Benjamim Maranhão", city: "João Pessoa · PB", capacity: 16, image: "bem-estar.webp", tag: "BEM-ESTAR", description: "Uma manhã para desacelerar, respirar e cuidar do corpo em meio ao verde." }
];
const PEOPLE = [
  ["Lívia Monteiro", "livia.monteiro@exemplo.test"], ["Caio Nascimento", "caio.nascimento@exemplo.test"], ["Iara Medeiros", "iara.medeiros@exemplo.test"], ["Pedro Henrique Lima", "pedro.lima@exemplo.test"], ["Joana Carvalho", "joana.carvalho@exemplo.test"], ["Ravi Fernandes", "ravi.fernandes@exemplo.test"], ["Cecília Ramos", "cecilia.ramos@exemplo.test"], ["Davi Albuquerque", "davi.albuquerque@exemplo.test"],
  ["Aline Vieira", "aline.vieira@exemplo.test"], ["Miguel Araújo", "miguel.araujo@exemplo.test"], ["Nina Barros", "nina.barros@exemplo.test"], ["Tomás Cavalcanti", "tomas.cavalcanti@exemplo.test"], ["Bia Dantas", "bia.dantas@exemplo.test"], ["Samuel Farias", "samuel.farias@exemplo.test"], ["Elisa Moreira", "elisa.moreira@exemplo.test"], ["Luan Peixoto", "luan.peixoto@exemplo.test"],
  ["Marina Paes", "marina.paes@exemplo.test"], ["André Vilar", "andre.vilar@exemplo.test"], ["Malu Pontes", "malu.pontes@exemplo.test"], ["Heitor Reis", "heitor.reis@exemplo.test"], ["Luiza Tavares", "luiza.tavares@exemplo.test"], ["Ícaro Bezerra", "icaro.bezerra@exemplo.test"], ["Sofia Brito", "sofia.brito@exemplo.test"], ["Arthur Siqueira", "arthur.siqueira@exemplo.test"],
  ["Rita Cavalcante", "rita.cavalcante@exemplo.test"], ["Noah Azevedo", "noah.azevedo@exemplo.test"], ["Clara Nóbrega", "clara.nobrega@exemplo.test"], ["Enzo Gouveia", "enzo.gouveia@exemplo.test"], ["Júlia Queiroz", "julia.queiroz@exemplo.test"], ["Breno Falcão", "breno.falcao@exemplo.test"], ["Olívia Braga", "olivia.braga@exemplo.test"], ["Gael Moura", "gael.moura@exemplo.test"],
  ["Dandara Lopes", "dandara.lopes@exemplo.test"], ["Felipe Neves", "felipe.neves@exemplo.test"], ["Mirela Costa", "mirela.costa@exemplo.test"], ["Yuri Freire", "yuri.freire@exemplo.test"], ["Laís Pinheiro", "lais.pinheiro@exemplo.test"], ["Bento Lacerda", "bento.lacerda@exemplo.test"], ["Teresa Valença", "teresa.valenca@exemplo.test"], ["João Miguel Torres", "joaomiguel.torres@exemplo.test"],
  ["Isadora Gomes", "isadora.gomes@exemplo.test"], ["Danilo Brito", "danilo.brito@exemplo.test"], ["Amara Oliveira", "amara.oliveira@exemplo.test"], ["Vicente Soares", "vicente.soares@exemplo.test"], ["Rebeca Martins", "rebeca.martins@exemplo.test"], ["Léo Maciel", "leo.maciel@exemplo.test"], ["Cora Sampaio", "cora.sampaio@exemplo.test"], ["Otávio Guimarães", "otavio.guimaraes@exemplo.test"]
];
const TICKETS = [
  ["Pista", "Pista", "Meia-entrada", "Pista", "Área VIP", "Pista", "Meia-entrada", "Pista"],
  ["Inscrição geral", "Inscrição geral", "Estudante", "Inscrição geral", "Passaporte", "Inscrição geral", "Estudante", "Inscrição geral"],
  ["Degustação", "Entrada geral", "Entrada geral", "Meia-entrada", "Degustação", "Entrada geral", "Entrada geral", "Meia-entrada"],
  ["5 km", "5 km", "5 km", "Dupla", "5 km", "5 km", "5 km", "Infantil"],
  ["Feira + oficina", "Feira", "Feira", "Feira + oficina", "Feira", "Feira", "Feira", "Feira"],
  ["Manhã completa", "Manhã completa", "Prática de yoga", "Manhã completa", "Manhã completa", "Prática de yoga", "Manhã completa", "Manhã completa"]
];

function allowedOrigin(origin) {
  return ALLOWED_ORIGINS.has(origin || "") || DEV_ORIGINS.has(origin || "");
}
function headers(origin) {
  const result = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Vary": "Origin"
  });
  if (allowedOrigin(origin)) {
    result.set("Access-Control-Allow-Origin", origin);
    result.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    result.set("Access-Control-Allow-Headers", "Content-Type");
    result.set("Access-Control-Max-Age", "86400");
  }
  return result;
}
function json(data, status, origin) {
  return new Response(JSON.stringify(data), { status: status || 200, headers: headers(origin) });
}
function camelEvent(row) {
  return {
    id: row.id, slug: row.slug, codePrefix: row.code_prefix, name: row.name, category: row.category,
    date: row.event_date, time: row.start_time, venue: row.venue, city: row.city, capacity: row.capacity,
    image: row.image, tag: row.tag, description: row.description
  };
}
function camelParticipant(row) {
  return {
    id: row.id, name: row.name, email: row.email, eventId: row.event_id, code: row.code,
    ticketType: row.ticket_type, ticketStatus: row.ticket_status, checkedInAt: row.checked_in_at,
    checkedInBy: row.checked_in_by, createdAt: row.created_at, updatedAt: row.updated_at
  };
}
function camelCheckin(row) {
  return {
    id: row.id, opId: row.op_id, participantId: row.participant_id, eventId: row.event_id,
    code: row.code, userName: row.user_name, checkedInAt: row.checked_in_at,
    source: row.source, ticketType: row.ticket_type
  };
}

async function prepareDatabase(db) {
  await db.exec(
    "CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, code_prefix TEXT NOT NULL, name TEXT NOT NULL, category TEXT NOT NULL, event_date TEXT NOT NULL, start_time TEXT NOT NULL, venue TEXT NOT NULL, city TEXT NOT NULL, capacity INTEGER NOT NULL, image TEXT NOT NULL, tag TEXT NOT NULL, description TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);" +
    "CREATE TABLE IF NOT EXISTS participants (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', event_id TEXT NOT NULL REFERENCES events(id), code TEXT NOT NULL UNIQUE, ticket_type TEXT NOT NULL, ticket_status TEXT NOT NULL CHECK(ticket_status IN ('valid','cancelled')), checked_in_at TEXT, checked_in_by TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);" +
    "CREATE TABLE IF NOT EXISTS checkins (id TEXT PRIMARY KEY, op_id TEXT NOT NULL UNIQUE, participant_id TEXT NOT NULL UNIQUE REFERENCES participants(id), event_id TEXT NOT NULL REFERENCES events(id), code TEXT NOT NULL, user_name TEXT NOT NULL, checked_in_at TEXT NOT NULL, source TEXT NOT NULL CHECK(source IN ('online','offline')), ticket_type TEXT NOT NULL);" +
    "CREATE INDEX IF NOT EXISTS participants_event_idx ON participants(event_id);" +
    "CREATE INDEX IF NOT EXISTS participants_status_idx ON participants(ticket_status, checked_in_at);" +
    "CREATE INDEX IF NOT EXISTS checkins_event_time_idx ON checkins(event_id, checked_in_at DESC);"
  );
  const eventCount = await db.prepare("SELECT COUNT(*) AS count FROM events").first();
  if (Number(eventCount && eventCount.count) > 0) return;
  const now = Date.now();
  const statements = [];
  EVENTS.forEach(function (event) {
    statements.push(db.prepare("INSERT OR IGNORE INTO events (id,slug,code_prefix,name,category,event_date,start_time,venue,city,capacity,image,tag,description) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)")
      .bind(event.id,event.slug,event.codePrefix,event.name,event.category,event.date,event.time,event.venue,event.city,event.capacity,event.image,event.tag,event.description));
  });
  EVENTS.forEach(function (event, eventIndex) {
    for (let i = 0; i < 8; i++) {
      const person = PEOPLE[eventIndex * 8 + i];
      const checkedInAt = i < 2 ? new Date(now - ((eventIndex * 19 + i * 11 + 18) * 60000)).toISOString() : null;
      const checkedInBy = i < 2 ? ["Marina Costa", "Rafael Lima", "Joana Alves"][(eventIndex + i) % 3] : null;
      const createdAt = new Date(now - (eventIndex * 86400000 + i * 3600000)).toISOString();
      const participantId = "p-" + event.slug + "-" + String(i + 1).padStart(2, "0");
      const code = "SOL-" + event.codePrefix + "-" + String(i + 1).padStart(3, "0");
      const ticketStatus = i === 7 ? "cancelled" : "valid";
      statements.push(db.prepare("INSERT OR IGNORE INTO participants (id,name,email,event_id,code,ticket_type,ticket_status,checked_in_at,checked_in_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
        .bind(participantId,person[0],person[1],event.id,code,TICKETS[eventIndex][i],ticketStatus,checkedInAt,checkedInBy,createdAt,createdAt));
      if (checkedInAt) {
        const id = "seed-" + participantId;
        statements.push(db.prepare("INSERT OR IGNORE INTO checkins (id,op_id,participant_id,event_id,code,user_name,checked_in_at,source,ticket_type) VALUES (?,?,?,?,?,?,?,?,?)")
          .bind(id,id,participantId,event.id,code,checkedInBy,checkedInAt,"online",TICKETS[eventIndex][i]));
      }
    }
  });
  await db.batch(statements);
}
async function ensureDatabase(db) {
  if (!schemaReady) schemaReady = prepareDatabase(db).catch(function (error) { schemaReady = null; throw error; });
  await schemaReady;
}
async function getBootstrap(db) {
  const [eventRows, participantRows, checkinRows] = await Promise.all([
    db.prepare("SELECT * FROM events ORDER BY event_date ASC").all(),
    db.prepare("SELECT * FROM participants ORDER BY name COLLATE NOCASE ASC").all(),
    db.prepare("SELECT * FROM checkins ORDER BY checked_in_at DESC LIMIT 500").all()
  ]);
  return {
    events: (eventRows.results || []).map(camelEvent),
    participants: (participantRows.results || []).map(camelParticipant),
    checkins: (checkinRows.results || []).map(camelCheckin),
    demo: true,
    syncMode: "demonstration"
  };
}
async function participantByCode(db, code, id) {
  const row = await db.prepare("SELECT * FROM participants WHERE code = ? OR id = ? LIMIT 1").bind(code || "", id || "").first();
  return row ? camelParticipant(row) : null;
}
async function findCheckinByOp(db, opId) {
  const row = await db.prepare("SELECT * FROM checkins WHERE op_id = ?").bind(opId).first();
  return row ? camelCheckin(row) : null;
}
async function handleCheckin(request, db, origin) {
  let input;
  try { input = await request.json(); } catch (_) { return json({ state: "invalid", message: "O conteúdo do check-in não é válido." }, 400, origin); }
  const code = String(input.code || "").trim().replace(/\s+/g, "").toUpperCase();
  const participantId = String(input.participantId || "").slice(0, 100);
  const userName = String(input.userName || "Equipe de entrada").trim().slice(0, 80) || "Equipe de entrada";
  const opId = String(input.opId || crypto.randomUUID()).slice(0, 100);
  const checkedInAt = Number.isFinite(Date.parse(input.checkedInAt)) ? new Date(input.checkedInAt).toISOString() : new Date().toISOString();
  const source = input.source === "offline" ? "offline" : "online";
  if (!code || !participantId) return json({ state: "invalid", message: "Código ou participante ausente." }, 400, origin);
  const replay = await findCheckinByOp(db, opId);
  if (replay) {
    const participant = await participantByCode(db, replay.code, replay.participantId);
    return json({ state: "approved", participant: participant, checkin: replay, idempotent: true }, 200, origin);
  }
  let row = await db.prepare("SELECT * FROM participants WHERE id = ? AND code = ?").bind(participantId, code).first();
  if (!row) return json({ state: "invalid", message: "Código inválido. Não encontramos este ingresso." }, 404, origin);
  if (row.ticket_status === "cancelled") return json({ state: "cancelled", message: "Este ingresso foi cancelado. A entrada não pode ser liberada.", participant: camelParticipant(row) }, 409, origin);
  if (row.checked_in_at) return json({ state: "used", message: "Este ingresso já foi utilizado às " + new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(row.checked_in_at)) + ", validado por " + (row.checked_in_by || "equipe") + ".", participant: camelParticipant(row) }, 409, origin);

  const update = db.prepare("UPDATE participants SET checked_in_at = ?, checked_in_by = ?, updated_at = ? WHERE id = ? AND code = ? AND ticket_status = 'valid' AND checked_in_at IS NULL RETURNING *")
    .bind(checkedInAt, userName, checkedInAt, participantId, code);
  const log = db.prepare("INSERT OR IGNORE INTO checkins (id,op_id,participant_id,event_id,code,user_name,checked_in_at,source,ticket_type) SELECT ?, ?, p.id, p.event_id, p.code, ?, ?, ?, p.ticket_type FROM participants p WHERE p.id = ? AND p.code = ? AND p.checked_in_at = ? AND p.checked_in_by = ? AND NOT EXISTS (SELECT 1 FROM checkins c WHERE c.participant_id = p.id)")
    .bind(opId, opId, userName, checkedInAt, source, participantId, code, checkedInAt, userName);
  const results = await db.batch([update, log]);
  const updated = results[0] && results[0].results && results[0].results[0];
  if (!updated) {
    row = await db.prepare("SELECT * FROM participants WHERE id = ? AND code = ?").bind(participantId, code).first();
    if (!row) return json({ state: "invalid", message: "Código inválido. Não encontramos este ingresso." }, 404, origin);
    if (row.ticket_status === "cancelled") return json({ state: "cancelled", message: "Este ingresso foi cancelado. A entrada não pode ser liberada.", participant: camelParticipant(row) }, 409, origin);
    return json({ state: "used", message: "Este ingresso já foi utilizado. A entrada duplicada foi bloqueada.", participant: camelParticipant(row) }, 409, origin);
  }
  const [fresh, freshLog] = await Promise.all([
    db.prepare("SELECT * FROM participants WHERE id = ?").bind(participantId).first(),
    db.prepare("SELECT * FROM checkins WHERE op_id = ?").bind(opId).first()
  ]);
  return json({ state: "approved", participant: camelParticipant(fresh), checkin: freshLog ? camelCheckin(freshLog) : {
    id: opId, opId: opId, participantId: participantId, eventId: fresh.event_id, code: code,
    userName: userName, checkedInAt: checkedInAt, source: source, ticketType: fresh.ticket_type
  } }, 200, origin);
}
async function handleParticipant(request, db, origin) {
  let input;
  try { input = await request.json(); } catch (_) { return json({ message: "Os dados do participante não são válidos." }, 400, origin); }
  const p = input && input.participant;
  if (!p || !p.id || !p.name || !p.code || !p.eventId || !p.ticketType) return json({ message: "Preencha nome, evento, ingresso e código." }, 400, origin);
  const name = String(p.name).trim().slice(0, 80);
  const email = String(p.email || "").trim().slice(0, 100);
  const code = String(p.code).trim().replace(/\s+/g, "").toUpperCase().slice(0, 48);
  const ticketType = String(p.ticketType).trim().slice(0, 50);
  const status = p.ticketStatus === "cancelled" ? "cancelled" : "valid";
  const participantId = String(p.id).trim().slice(0, 100);
  const eventId = String(p.eventId).trim().slice(0, 100);
  if (!name || !code || !ticketType || !participantId || !eventId) return json({ message: "Confira os dados obrigatórios do participante." }, 400, origin);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ message: "Informe um e-mail válido." }, 400, origin);
  const createdAt = Number.isFinite(Date.parse(p.createdAt)) ? new Date(p.createdAt).toISOString() : new Date().toISOString();
  const updatedAt = new Date().toISOString();
  const event = await db.prepare("SELECT id FROM events WHERE id = ?").bind(eventId).first();
  if (!event) return json({ message: "O evento selecionado não existe." }, 400, origin);
  const existingCode = await db.prepare("SELECT id FROM participants WHERE code = ? AND id != ?").bind(code, participantId).first();
  if (existingCode) return json({ message: "Este código já pertence a outra credencial." }, 409, origin);
  await db.prepare("INSERT INTO participants (id,name,email,event_id,code,ticket_type,ticket_status,checked_in_at,checked_in_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,email=excluded.email,event_id=excluded.event_id,code=excluded.code,ticket_type=excluded.ticket_type,ticket_status=excluded.ticket_status,updated_at=excluded.updated_at")
    .bind(participantId,name,email,eventId,code,ticketType,status,p.checkedInAt || null,p.checkedInBy || null,createdAt,updatedAt).run();
  const row = await db.prepare("SELECT * FROM participants WHERE id = ?").bind(participantId).first();
  return json({ participant: camelParticipant(row), demo: true }, 200, origin);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") {
      if (!allowedOrigin(origin)) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: headers(origin) });
    }
    if (!["GET", "POST"].includes(request.method)) return json({ message: "Método não permitido." }, 405, origin);
    if (url.pathname === "/api/health" && request.method === "GET") {
      try {
        await ensureDatabase(env.DB);
        const [events, participants, checkins] = await Promise.all([
          env.DB.prepare("SELECT COUNT(*) AS count FROM events").first(),
          env.DB.prepare("SELECT COUNT(*) AS count FROM participants").first(),
          env.DB.prepare("SELECT COUNT(*) AS count FROM checkins").first()
        ]);
        return json({
          ok: true,
          database: "Cloudflare D1",
          project: "Soleira",
          demo: true,
          records: {
            events: Number(events && events.count || 0),
            participants: Number(participants && participants.count || 0),
            checkins: Number(checkins && checkins.count || 0)
          }
        }, 200, origin);
      } catch (error) {
        console.error("Soleira D1 health check failed", error);
        return json({ ok: false, database: "Cloudflare D1", project: "Soleira", message: "A base da demonstração está indisponível." }, 503, origin);
      }
    }
    if (!url.pathname.startsWith("/api/")) return json({ message: "Rota não encontrada." }, 404, origin);
    if (!allowedOrigin(origin)) return json({ message: "Origem não autorizada para esta demonstração." }, 403, origin);
    try {
      await ensureDatabase(env.DB);
      if (url.pathname === "/api/bootstrap" && request.method === "GET") return json(await getBootstrap(env.DB), 200, origin);
      if (url.pathname === "/api/checkin" && request.method === "POST") return await handleCheckin(request, env.DB, origin);
      if (url.pathname === "/api/participants" && request.method === "POST") return handleParticipant(request, env.DB, origin);
      return json({ message: "Rota não encontrada." }, 404, origin);
    } catch (error) {
      console.error("Soleira API request failed", error);
      return json({ message: "Não foi possível acessar a base demonstrativa." }, 500, origin);
    }
  }
};
