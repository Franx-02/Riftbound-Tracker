import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ActualizacionService } from './core/actualizacion.service';

@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  templateUrl: './app.html',
  styles: `
    .version-nueva {
      position: fixed;
      left: 50%;
      bottom: calc(var(--alto-nav) + 16px);
      z-index: 50;
      transform: translateX(-50%);
      display: flex;
      align-items: center;
      gap: 12px;
      max-width: calc(100vw - 32px);
      padding: 10px 10px 10px 16px;
      border-radius: 999px;
      background: var(--surface-2);
      border: 1px solid var(--border-claro);
      box-shadow: var(--sombra);
      font-size: 0.9rem;
    }
    .version-nueva button {
      padding: 6px 14px;
      border-radius: 999px;
      white-space: nowrap;
    }
  `,
})
export class App {
  protected readonly actualizacion = inject(ActualizacionService);

  constructor() {
    this.actualizacion.iniciar();
  }
}
