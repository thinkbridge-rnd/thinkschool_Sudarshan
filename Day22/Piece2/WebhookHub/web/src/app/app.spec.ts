import { TestBed } from '@angular/core/testing';
import { App } from './app';

// Shows that the app starts and that the test setup works locally and in CI.
describe('App', () => {
  it('renders the product name', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('h1')?.textContent).toContain('WebhookHub');
  });
});
