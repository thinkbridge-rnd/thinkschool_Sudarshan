import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/**
 * The outer shell of the dashboard. It stays small because each screen is a
 * separate feature that the router shows inside it.
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {}
