import { useCallback, useEffect, useState } from "react";
import {
  preguntar,
  getHealth,
  getRagCorpus,
  getReadiness,
  getSystemPrompt,
  reindexCorpus,
  retrieveRagDebug,
} from "./api";
import StatusPanel from "./components/StatusPanel";
import MinutaForm from "./components/MinutaForm";
import MinutaResult from "./components/MinutaResult";
import HistoryPanel from "./components/HistoryPanel";
import DebugPanel from "./components/DebugPanel";

const DEMO_PRESETS = [
  {
    id: "asistencia",
    label: "Caso 1 — Consulta de asistencia",
    session_id: "demo_1",
    consulta: "¿Cuál es el porcentaje mínimo de asistencia para teóricos y prácticos?",
  },
  {
    id: "compleja",
    label: "Caso 2 — Consulta compleja",
    session_id: "demo_2",
    consulta: "¿Qué ocurre si repruebo una asignatura y cuáles son los requisitos de titulación?",
  },
  {
    id: "sin_respuesta",
    label: "Caso 3 — Sin respuesta",
    session_id: "demo_3",
    consulta: "¿Cuál es el menú del casino de la universidad?",
  },
];

const INITIAL_FORM = {
  session_id: "demo_1",
  consulta: "",
};

export default function App() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [health, setHealth] = useState(null);
  const [readiness, setReadiness] = useState(null);
  const [statusError, setStatusError] = useState("");
  const [loadingStatus, setLoadingStatus] = useState(false);

  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loadingMinuta, setLoadingMinuta] = useState(false);
  const [reindexing, setReindexing] = useState(false);
  const [history, setHistory] = useState([]);

  const [systemPrompt, setSystemPrompt] = useState("");
  const [corpus, setCorpus] = useState(null);
  const [ragDebug, setRagDebug] = useState(null);
  const [debugLoading, setDebugLoading] = useState(false);
  const [debugError, setDebugError] = useState("");

  const loadDebugData = useCallback(async () => {
    try {
      const [promptData, corpusData] = await Promise.all([
        getSystemPrompt(),
        getRagCorpus(),
      ]);
      setSystemPrompt(promptData.system_prompt ?? "");
      setCorpus(corpusData);
    } catch (err) {
      setDebugError(err.message ?? "Error al cargar datos de depuración");
    }
  }, []);

  const fetchRagDebug = useCallback(async (consulta) => {
    if (!consulta.trim()) return;

    setDebugLoading(true);
    setDebugError("");

    try {
      const data = await retrieveRagDebug(consulta.trim());
      setRagDebug(data);
    } catch (err) {
      setRagDebug(null);
      setDebugError(err.message ?? "Error al recuperar fragmentos RAG");
    } finally {
      setDebugLoading(false);
    }
  }, []);

  const refreshStatus = useCallback(async () => {
    setLoadingStatus(true);
    setStatusError("");

    try {
      const [healthData, readyData] = await Promise.allSettled([
        getHealth(),
        getReadiness(),
      ]);

      if (healthData.status === "fulfilled") {
        setHealth(healthData.value);
      } else {
        setHealth(null);
      }

      if (readyData.status === "fulfilled") {
        setReadiness(readyData.value);
      } else {
        setReadiness(null);
        setStatusError(
          readyData.reason?.message ?? "El sistema aun no esta listo",
        );
      }
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    refreshStatus();
    loadDebugData();
  }, [refreshStatus, loadDebugData]);

  async function handleSubmit(event) {
    event.preventDefault();
    setLoadingMinuta(true);
    setError("");
    setResult(null);

    const entry = {
      id: crypto.randomUUID(),
      at: new Date().toISOString(),
      request: { ...form },
      response: null,
      error: null,
    };

    try {
      const consulta = form.consulta;
      void fetchRagDebug(consulta);
      const payload = { pregunta: form.consulta, session_id: form.session_id };
      const data = await preguntar(payload);
      setResult(data);
      entry.response = data;
      setHistory((prev) => [entry, ...prev]);
    } catch (err) {
      const message = err.message ?? "Error desconocido";
      setError(message);
      entry.error = message;
      setHistory((prev) => [entry, ...prev]);
    } finally {
      setLoadingMinuta(false);
    }
  }

  function applyPreset(preset) {
    setForm({
      session_id: preset.session_id,
      consulta: preset.consulta,
    });
    setError("");
    setResult(null);
  }

  async function handleReindex() {
    setReindexing(true);
    setError("");

    try {
      const data = await reindexCorpus();
      setResult(data);
      await refreshStatus();
      await loadDebugData();
      setRagDebug(null);
    } catch (err) {
      setError(err.message ?? "Error al reindexar");
    } finally {
      setReindexing(false);
    }
  }

  return (
    <div className="app">
      <a className="skip-link" href="#main-content">
        Saltar al contenido
      </a>

      <header className="header">
        <div>
          <p className="eyebrow">Ingeniería Informática — IA Embebida</p>
          <h1>Asistente Académico Universitario</h1>
          <p className="subtitle">
            Panel de pruebas para LLM + RAG + Redis + LangChain + Ollama
          </p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={refreshStatus}
            disabled={loadingStatus}
          >
            {loadingStatus ? "Verificando…" : "Verificar estado"}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleReindex}
            disabled={reindexing}
          >
            {reindexing ? "Reindexando…" : "Reindexar RAG"}
          </button>
        </div>
      </header>

      <main id="main-content" className="layout">
        <section className="column">
          <StatusPanel
            health={health}
            readiness={readiness}
            error={statusError}
            loading={loadingStatus}
          />

          <MinutaForm
            form={form}
            setForm={setForm}
            onSubmit={handleSubmit}
            loading={loadingMinuta}
            presets={DEMO_PRESETS}
            onPreset={applyPreset}
          />
        </section>

        <section className="column">
          <MinutaResult result={result} error={error} loading={loadingMinuta} />
          <HistoryPanel history={history} onClear={() => setHistory([])} />
        </section>
      </main>

      <DebugPanel
        systemPrompt={systemPrompt}
        corpus={corpus}
        ragDebug={ragDebug}
        loading={debugLoading || loadingMinuta}
        error={debugError}
        onRefreshCorpus={loadDebugData}
        onPreviewRag={() =>
          fetchRagDebug(form.consulta)
        }
        canPreviewRag={Boolean(form.consulta.trim())}
      />
    </div>
  );
}
