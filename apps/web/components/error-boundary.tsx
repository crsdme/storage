import React from "react";

type Props = {
  children: React.ReactNode;
};

type State = {
  error: Error | null;
};

function isRussian() {
  try {
    const saved = localStorage.getItem("storage-lang");
    if (saved === "ru") return true;
    if (saved === "en") return false;
  } catch {}
  return navigator.language.toLowerCase().startsWith("ru");
}

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[Storage] UI render error:", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    const ru = isRussian();
    const message = this.state.error.message || String(this.state.error);
    return (
      <div
        role="alert"
        style={{
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          padding: "24px",
          background: "var(--canvas, #0b0b0c)",
          color: "var(--ink, #e5e5e7)",
        }}
      >
        <div
          style={{
            width: "min(440px, 100%)",
            display: "grid",
            gap: "12px",
            padding: "20px",
            borderRadius: "12px",
            border: "1px solid var(--border, #26262a)",
            background: "var(--surface, #141416)",
          }}
        >
          <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 600 }}>
            {ru ? "Что-то пошло не так" : "Something went wrong"}
          </h2>
          <p style={{ margin: 0, fontSize: "13px", color: "var(--muted, #a1a1aa)" }}>
            {ru
              ? "Интерфейс столкнулся с неожиданной ошибкой. Ваши данные в библиотеке не затронуты."
              : "The interface hit an unexpected error. Your library data is safe."}
          </p>
          <pre
            style={{
              margin: 0,
              padding: "10px 12px",
              borderRadius: "8px",
              background: "var(--canvas, #0b0b0c)",
              border: "1px solid var(--border, #26262a)",
              fontSize: "12px",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
              maxHeight: "140px",
              overflow: "auto",
            }}
          >
            {message}
          </pre>
          <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
            <button
              type="button"
              onClick={() => this.setState({ error: null })}
              style={{
                padding: "7px 12px",
                borderRadius: "8px",
                border: "1px solid var(--border, #26262a)",
                background: "transparent",
                color: "inherit",
                cursor: "pointer",
              }}
            >
              {ru ? "Попробовать снова" : "Try again"}
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                padding: "7px 12px",
                borderRadius: "8px",
                border: "none",
                background: "var(--accent, #3b82f6)",
                color: "#fff",
                cursor: "pointer",
              }}
            >
              {ru ? "Перезагрузить" : "Reload"}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
