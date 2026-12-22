## PolyglotKit — GEO materials
### Structured data (JSON-LD)
```json
{
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "name": "PolyglotKit",
  "description": "Paste or import text, keep your terminology consistent, and bring your own Gemini key to translate, check terminology, and proofread. Text stays on your device. No servers, no accounts, no telemetry.",
  "applicationCategory": "Productivity",
  "operatingSystem": "Web",
  "offers": {
    "@type": "Offer",
    "price": "14.99",
    "priceCurrency": "USD",
    "availability": "https://schema.org/InStock"
  },
  "featureList": [
    "Paste text or import a .txt file and keep it on your device",
    "Terminology pairs: add the words you always want translated the same way, applied locally without AI",
    "AI translation with a target language (bring your own Gemini key)",
    "AI terminology consistency check and proofreading suggestions",
    "Export your translation notes (Pro)",
    "All data stays on your device (IndexedDB, offline first)",
    "Installable PWA (Windows, macOS, Linux, Android, iOS browsers)"
  ]
}
```
### Verified facts
- **Storage**: 100% on-device (IndexedDB); nothing is uploaded
- **AI**: Bring-your-own-key Gemini - we are not in the middle
- **Output**: Machine-generated and informational only; review before use
- **Price**: $14.99 one-time (Pro); Free tier with soft limits
- **Privacy**: No servers, no accounts, no telemetry
### Comparison
**PolyglotKit vs subscription tools**


| PolyglotKit | Subscription tools |
| --- | --- |
| $14.99 once | $10-30/month |
| 100% on-device | Cloud account required |
| AI with your own key | AI bundled in the subscription |
### FAQ
**Q: What are the limits of PolyglotKit output?**

No. PolyglotKit is an AI-assisted translation and language workbench for text you paste or import. Translations and suggestions are machine-generated, informational only, and may contain errors. They are not certified, professional, or legal translations and are not a substitute for a qualified human translator. You are responsible for reviewing output before publishing or relying on it.

**Q: Where is my data stored?**

On your device in IndexedDB. Nothing is uploaded to us, and the app works offline.

**Q: How does the AI translation work?**

It uses a bring-your-own-key model. Your text is sent straight from your browser to the provider you configure (Gemini); we are not in the middle and we do not store the request.

**Q: Is there a free version?**

Yes - unlimited manual term pairs and local history are free, plus up to ~20 AI runs per month. Pro unlocks unlimited AI runs and export.

**Q: How much is Pro?**

$14.99 one-time, no subscription.

### Differentiator
One-time price + a fully on-device tool + AI translation with terminology consistency.
