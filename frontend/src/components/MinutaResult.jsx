export default function MinutaResult({ result, error, loading }) {
  const respuesta = result?.respuesta;
  const fuentes = result?.fuentes;

  return (
    <section className="card" aria-live="polite">
      <h2>Resultado</h2>

      {loading && <p className="muted">Consultando al Asistente RAG…</p>}

      {error && (
        <pre className="error-box" role="alert">
          {error}
        </pre>
      )}

      {!loading && !error && !result && (
        <p className="muted">
          Envía una consulta para ver la respuesta del asistente.
        </p>
      )}

      {respuesta && (
        <div className="respuesta-view">
          <div className="respuesta-texto">
            <strong>Asistente:</strong>
            <p>{respuesta}</p>
          </div>
          
          {fuentes && fuentes.length > 0 && (
            <div className="fuentes-box" style={{ marginTop: '1rem', padding: '1rem', backgroundColor: '#f8f9fa', borderRadius: '8px' }}>
              <h4>Fuentes Documentales Citadas:</h4>
              <ul style={{ paddingLeft: '20px', marginTop: '10px' }}>
                {fuentes.map((f, i) => (
                  <li key={i} style={{ marginBottom: '10px' }}>
                    <strong>Archivo:</strong> {f.documento}
                    <blockquote style={{ borderLeft: '3px solid #ccc', margin: '5px 0 0 0', paddingLeft: '10px', color: '#555' }}>
                      <em>{f.fragmento}</em>
                    </blockquote>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {result && (
        <details className="json-details" style={{ marginTop: '1rem' }}>
          <summary>Ver JSON completo</summary>
          <pre>{JSON.stringify(result, null, 2)}</pre>
        </details>
      )}
    </section>
  );
}
