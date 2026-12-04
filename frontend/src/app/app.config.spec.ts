import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {Component} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {appConfig} from './app.config';

@Component({
  imports: [TranslatePipe],
  template: `{{ 'greeting' | translate }} / {{ 'fallbackOnly' | translate }}`
})
class TranslationHostComponent {}

describe('Application translations', () => {
  it('loads the browser language and updates the view when switching languages', () => {
    TestBed.configureTestingModule({
      imports: [TranslationHostComponent],
      providers: [...appConfig.providers, provideHttpClientTesting()]
    });
    const http = TestBed.inject(HttpTestingController);
    const translate = TestBed.inject(TranslateService);
    const fallbackRequest = http.expectOne(request => /^assets\/i18n\/\d+\.json\?v=\d+$/.test(request.url));
    fallbackRequest.flush({greeting: 'Default greeting', fallbackOnly: 'Fallback'});

    const fixture = TestBed.createComponent(TranslationHostComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent.trim()).toBe('Default greeting / Fallback');

    const selectedLanguage = translate.getFallbackLang() === '6' ? '2' : '6';
    translate.use(selectedLanguage);
    const selectedRequest = http.expectOne(fallbackRequest.request.url.replace(/\d+\.json/, `${selectedLanguage}.json`));
    selectedRequest.flush({greeting: 'Selected greeting'});
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent.trim()).toBe('Selected greeting / Fallback');
    http.verify();
  });
});
