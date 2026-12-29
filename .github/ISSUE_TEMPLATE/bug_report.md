name: Bug Report
description: Report a reproducible defect in AgenticVaradhi
body:
  - type: textarea
    id: repro
    attributes:
      label: Reproduction Steps
    validations:
      required: true
  - type: textarea
    id: doctor
    attributes:
      label: Output of `npm run cli -- doctor --json`
