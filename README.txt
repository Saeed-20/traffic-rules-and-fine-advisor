Traffic Rules and Fine Advisor - Website (Frontend + Backend)
AIC372 Knowledge Representation and Reasoning

HOW TO RUN (no installation needed, Python 3 only)
1. Open a terminal in this folder.
2. Run:  python3 backend/server.py
3. Open: http://localhost:8000

STRUCTURE
frontend/index.html   Web page
frontend/styles.css   Styling (charcoal + gold)
frontend/app.js       Calls the backend API and shows the result + trace
backend/server.py     Backend API + knowledge base (25 rules) + forward chaining

API
GET  /api/health   -> status, rule count, tau
GET  /api/rules    -> all 25 logical rules
POST /api/advise   -> case JSON in, violations / fine category / advice / trace out

HOW IT WORKS
- DL detections are accepted as symbolic facts only if confidence >= tau (0.70).
- The backend forward-chains the 25 Horn-clause rules to a fixpoint.
- Every derived fact is returned with its reasoning trace (rule used).
- Emergency vehicle + on duty waives the fine (exception overrides fine).
- Fine categories only; official amounts must be verified from the schedule.
