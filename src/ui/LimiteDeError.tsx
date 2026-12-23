import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Qué mostrar si algo falla. */
  alternativa?: ReactNode;
}

export class LimiteDeError extends Component<Props, { fallo: boolean }> {
  override state = { fallo: false };
  static getDerivedStateFromError() {
    return { fallo: true };
  }
  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn('Falló una parte de la página:', error.message, info.componentStack?.split('\n')[1]?.trim());
  }
  override render() {
    if (this.state.fallo) {
      return (
        this.props.alternativa ?? (
          <div className="cargando" role="alert">
            Esta parte no se pudo mostrar. Recarga la página para intentarlo de nuevo.
          </div>
        )
      );
    }
    return this.props.children;
  }
}
