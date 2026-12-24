Clip an over-long diagram label instead of failing the lesson

The failure behind 3 of 6 starts was a diagram label one character over 32,
e.g. SELECT first_name, last_name FROM customers; at 44. Every layout, kind and
link count in those replies was correct. repairReply() now clips node labels,
notes, link labels and axis titles at a word boundary before validation, so the
lesson renders; captions, explain parts, questions and feedback are never
touched, so a real problem still fails and retries with the named field. 22 tests.
