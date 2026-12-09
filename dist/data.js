(function () {
  const events = [
    { id: "evt-mare", slug: "mare", codePrefix: "MAR", name: "Maré de Dentro", category: "Música ao vivo", date: "2026-12-19", time: "17:30", venue: "Praia de Cabo Branco", city: "João Pessoa · PB", capacity: 24, image: "festival.webp", tag: "MÚSICA", description: "Uma noite de música brasileira, brisa do mar e encontros na areia." },
    { id: "evt-nexo", slug: "nexo", codePrefix: "NEX", name: "Nexo — Ideias em Movimento", category: "Tecnologia & negócios", date: "2027-01-14", time: "08:30", venue: "Centro Cultural Estação", city: "Recife · PE", capacity: 22, image: "summit.webp", tag: "ENCONTRO", description: "Conversas práticas sobre tecnologia, criatividade e o futuro do trabalho." },
    { id: "evt-quintal", slug: "quintal", codePrefix: "QUI", name: "Mesa de Quintal", category: "Gastronomia", date: "2027-01-20", time: "11:00", venue: "Mercado da Praça", city: "João Pessoa · PB", capacity: 20, image: "sabores.webp", tag: "GASTRONOMIA", description: "Sabores da nossa terra reunidos em uma feira para provar sem pressa." },
    { id: "evt-pulso", slug: "pulso", codePrefix: "PUL", name: "Pulso da Cidade 5K", category: "Esporte & bem-estar", date: "2027-01-31", time: "06:00", venue: "Parque da Lagoa", city: "João Pessoa · PB", capacity: 24, image: "corrida.webp", tag: "CORRIDA", description: "Uma corrida leve, aberta a todos os ritmos e feita para celebrar a cidade." },
    { id: "evt-ciranda", slug: "ciranda", codePrefix: "CIR", name: "Ciranda de Ideias", category: "Arte & design", date: "2027-02-07", time: "10:00", venue: "Casa Criativa do Centro", city: "Campina Grande · PB", capacity: 18, image: "criativa.webp", tag: "FEIRA CRIATIVA", description: "Arte independente, livros, cerâmica e gente que faz com as próprias mãos." },
    { id: "evt-folhas", slug: "folhas", codePrefix: "FOL", name: "Entre Folhas", category: "Bem-estar", date: "2027-02-14", time: "07:30", venue: "Jardim Botânico Benjamim Maranhão", city: "João Pessoa · PB", capacity: 16, image: "bem-estar.webp", tag: "BEM-ESTAR", description: "Uma manhã para desacelerar, respirar e cuidar do corpo em meio ao verde." }
  ];

  const people = [
    ["Lívia Monteiro", "livia.monteiro@exemplo.test"], ["Caio Nascimento", "caio.nascimento@exemplo.test"],
    ["Iara Medeiros", "iara.medeiros@exemplo.test"], ["Pedro Henrique Lima", "pedro.lima@exemplo.test"],
    ["Joana Carvalho", "joana.carvalho@exemplo.test"], ["Ravi Fernandes", "ravi.fernandes@exemplo.test"],
    ["Cecília Ramos", "cecilia.ramos@exemplo.test"], ["Davi Albuquerque", "davi.albuquerque@exemplo.test"],
    ["Aline Vieira", "aline.vieira@exemplo.test"], ["Miguel Araújo", "miguel.araujo@exemplo.test"],
    ["Nina Barros", "nina.barros@exemplo.test"], ["Tomás Cavalcanti", "tomas.cavalcanti@exemplo.test"],
    ["Bia Dantas", "bia.dantas@exemplo.test"], ["Samuel Farias", "samuel.farias@exemplo.test"],
    ["Elisa Moreira", "elisa.moreira@exemplo.test"], ["Luan Peixoto", "luan.peixoto@exemplo.test"],
    ["Marina Paes", "marina.paes@exemplo.test"], ["André Vilar", "andre.vilar@exemplo.test"],
    ["Malu Pontes", "malu.pontes@exemplo.test"], ["Heitor Reis", "heitor.reis@exemplo.test"],
    ["Luiza Tavares", "luiza.tavares@exemplo.test"], ["Ícaro Bezerra", "icaro.bezerra@exemplo.test"],
    ["Sofia Brito", "sofia.brito@exemplo.test"], ["Arthur Siqueira", "arthur.siqueira@exemplo.test"],
    ["Rita Cavalcante", "rita.cavalcante@exemplo.test"], ["Noah Azevedo", "noah.azevedo@exemplo.test"],
    ["Clara Nóbrega", "clara.nobrega@exemplo.test"], ["Enzo Gouveia", "enzo.gouveia@exemplo.test"],
    ["Júlia Queiroz", "julia.queiroz@exemplo.test"], ["Breno Falcão", "breno.falcao@exemplo.test"],
    ["Olívia Braga", "olivia.braga@exemplo.test"], ["Gael Moura", "gael.moura@exemplo.test"],
    ["Dandara Lopes", "dandara.lopes@exemplo.test"], ["Felipe Neves", "felipe.neves@exemplo.test"],
    ["Mirela Costa", "mirela.costa@exemplo.test"], ["Yuri Freire", "yuri.freire@exemplo.test"],
    ["Laís Pinheiro", "lais.pinheiro@exemplo.test"], ["Bento Lacerda", "bento.lacerda@exemplo.test"],
    ["Teresa Valença", "teresa.valenca@exemplo.test"], ["João Miguel Torres", "joaomiguel.torres@exemplo.test"],
    ["Isadora Gomes", "isadora.gomes@exemplo.test"], ["Danilo Brito", "danilo.brito@exemplo.test"],
    ["Amara Oliveira", "amara.oliveira@exemplo.test"], ["Vicente Soares", "vicente.soares@exemplo.test"],
    ["Rebeca Martins", "rebeca.martins@exemplo.test"], ["Léo Maciel", "leo.maciel@exemplo.test"],
    ["Cora Sampaio", "cora.sampaio@exemplo.test"], ["Otávio Guimarães", "otavio.guimaraes@exemplo.test"]
  ];

  const ticketSets = [
    ["Pista", "Pista", "Meia-entrada", "Pista", "Área VIP", "Pista", "Meia-entrada", "Pista"],
    ["Inscrição geral", "Inscrição geral", "Estudante", "Inscrição geral", "Passaporte", "Inscrição geral", "Estudante", "Inscrição geral"],
    ["Degustação", "Entrada geral", "Entrada geral", "Meia-entrada", "Degustação", "Entrada geral", "Entrada geral", "Meia-entrada"],
    ["5 km", "5 km", "5 km", "Dupla", "5 km", "5 km", "5 km", "Infantil"],
    ["Feira + oficina", "Feira", "Feira", "Feira + oficina", "Feira", "Feira", "Feira", "Feira"],
    ["Manhã completa", "Manhã completa", "Prática de yoga", "Manhã completa", "Manhã completa", "Prática de yoga", "Manhã completa", "Manhã completa"]
  ];

  function makeSeed() {
    const participants = [];
    events.forEach(function (event, eventIndex) {
      for (let i = 0; i < 8; i++) {
        const person = people[eventIndex * 8 + i];
        const checked = i < 2;
        participants.push({
          id: "p-" + event.slug + "-" + String(i + 1).padStart(2, "0"),
          name: person[0],
          email: person[1],
          eventId: event.id,
          code: "SOL-" + event.codePrefix + "-" + String(i + 1).padStart(3, "0"),
          ticketType: ticketSets[eventIndex][i],
          ticketStatus: i === 7 ? "cancelled" : "valid",
          checkedInAt: checked ? new Date(Date.now() - ((eventIndex * 19 + i * 11 + 18) * 60000)).toISOString() : null,
          checkedInBy: checked ? ["Marina Costa", "Rafael Lima", "Joana Alves"][((eventIndex + i) % 3)] : null,
          createdAt: new Date(Date.now() - (eventIndex * 86400000 + i * 3600000)).toISOString()
        });
      }
    });
    const checkins = participants.filter(function (person) { return Boolean(person.checkedInAt); }).map(function (person) {
      return {
        id: "seed-" + person.id,
        opId: "seed-" + person.id,
        participantId: person.id,
        eventId: person.eventId,
        code: person.code,
        userName: person.checkedInBy,
        checkedInAt: person.checkedInAt,
        source: "online",
        ticketType: person.ticketType
      };
    });
    return { events: events.map(function (event) { return Object.assign({}, event); }), participants: participants, history: checkins, queue: [], activeEventId: events[0].id, lastHydratedAt: null };
  }

  window.SoleiraData = { events: events, makeSeed: makeSeed };
})();
