const formTitle = document.querySelector('#studentFormTitle');
const formDescription = document.querySelector('#studentFormDescription');
const statusMessage = document.querySelector('#studentFormStatus');
const responseForm = document.querySelector('#studentFormResponse');
const questionContainer = document.querySelector('#studentFormQuestion');
const answers = new Map();
let activeForm = null;
let currentQuestionIndex = 0;

function showStatus(message, isError = false) {
  statusMessage.textContent = message;
  statusMessage.classList.toggle('is-error', isError);
  statusMessage.hidden = !message;
}

function renderQuestion() {
  const question = activeForm.questions[currentQuestionIndex];
  questionContainer.replaceChildren();

  const legend = document.createElement('legend');
  legend.textContent = question.label;
  questionContainer.append(legend);

  const answer = answers.get(question.id);
  if (question.type === 'short_text' || question.type === 'long_text') {
    const input = document.createElement(question.type === 'long_text' ? 'textarea' : 'input');
    input.name = question.id;
    input.maxLength = 2000;
    input.required = Boolean(question.required);
    input.value = typeof answer === 'string' ? answer : '';
    input.setAttribute('aria-label', question.label);
    if (question.type === 'long_text') input.rows = 5;
    questionContainer.append(input);
  } else {
    const group = document.createElement('div');
    group.className = 'student-form-choice-list';
    question.options.forEach((option, index) => {
      const label = document.createElement('label');
      label.className = 'student-form-choice';
      const input = document.createElement('input');
      input.type = question.type === 'multiple_choice' ? 'checkbox' : 'radio';
      input.name = question.id;
      input.value = option;
      input.checked = Array.isArray(answer)
        ? answer.includes(option)
        : answer === option;
      const text = document.createElement('span');
      text.textContent = option;
      label.append(input, text);
      group.append(label);
    });
    if (question.required && question.type === 'single_choice') {
      const firstChoice = group.querySelector('input');
      if (firstChoice) firstChoice.required = true;
    }
    questionContainer.append(group);
  }

  const isFirst = currentQuestionIndex === 0;
  const isLast = currentQuestionIndex === activeForm.questions.length - 1;
  document.querySelector('#studentFormBack').hidden = isFirst;
  document.querySelector('#studentFormNext').hidden = isLast;
  document.querySelector('#studentFormSubmit').hidden = !isLast;
  document.querySelector('#studentFormProgressText').textContent =
    `Question ${currentQuestionIndex + 1} of ${activeForm.questions.length}`;
  document.querySelector('#studentFormProgressBar').style.width =
    `${((currentQuestionIndex + 1) / activeForm.questions.length) * 100}%`;
  showStatus('');
}

function captureCurrentAnswer() {
  const question = activeForm.questions[currentQuestionIndex];
  const controls = [...questionContainer.querySelectorAll('input, textarea')];
  if (question.type === 'multiple_choice') {
    answers.set(question.id, controls.filter(input => input.checked).map(input => input.value));
  } else if (question.type === 'single_choice') {
    answers.set(question.id, controls.find(input => input.checked)?.value || '');
  } else {
    answers.set(question.id, controls[0]?.value || '');
  }
}

function currentAnswerIsValid() {
  const question = activeForm.questions[currentQuestionIndex];
  const answer = answers.get(question.id);
  if (!question.required) return true;
  return Array.isArray(answer) ? answer.length > 0 : Boolean(String(answer || '').trim());
}

document.querySelector('#studentFormNext').addEventListener('click', () => {
  captureCurrentAnswer();
  if (!currentAnswerIsValid()) {
    showStatus('Please answer this required question to continue.', true);
    return;
  }
  currentQuestionIndex += 1;
  renderQuestion();
});

document.querySelector('#studentFormBack').addEventListener('click', () => {
  captureCurrentAnswer();
  currentQuestionIndex -= 1;
  renderQuestion();
});

responseForm.addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.target instanceof HTMLTextAreaElement) return;
  const isLast = currentQuestionIndex === activeForm?.questions.length - 1;
  if (!isLast) {
    event.preventDefault();
    document.querySelector('#studentFormNext').click();
  }
});

responseForm.addEventListener('submit', async event => {
  event.preventDefault();
  captureCurrentAnswer();
  if (!currentAnswerIsValid()) {
    showStatus('Please answer this required question before submitting.', true);
    return;
  }
  const submitButton = document.querySelector('#studentFormSubmit');
  submitButton.disabled = true;
  showStatus('Submitting your response…');
  try {
    const { error } = await window.SUPABASE_CLIENT
      .from('student_form_responses')
      .insert({ form_id: activeForm.id, answers: Object.fromEntries(answers) });
    if (error) throw error;
    responseForm.hidden = true;
    formDescription.hidden = true;
    formTitle.textContent = 'Thank you!';
    showStatus('Your response has been submitted.');
  } catch (error) {
    console.error('Student form response could not be submitted.', error);
    showStatus(`Your response could not be submitted. ${error.message || 'Please try again.'}`, true);
  } finally {
    submitButton.disabled = false;
  }
});

async function loadStudentForm() {
  const formId = new URLSearchParams(window.location.search).get('id');
  if (!formId || !window.SUPABASE_CLIENT) {
    formTitle.textContent = 'Form unavailable';
    showStatus('This form link is invalid or the form service is not configured.', true);
    return;
  }
  try {
    const { data, error } = await window.SUPABASE_CLIENT
      .from('student_forms')
      .select('id,title,description,questions,is_open')
      .eq('id', formId)
      .eq('is_open', true)
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      formTitle.textContent = 'Form unavailable';
      showStatus('This form is closed or the link is no longer available.', true);
      return;
    }
    activeForm = data;
    formTitle.textContent = data.title;
    formDescription.textContent = data.description || '';
    formDescription.hidden = !data.description;
    responseForm.hidden = false;
    renderQuestion();
  } catch (error) {
    console.error('Student form could not be loaded.', error);
    formTitle.textContent = 'Form unavailable';
    showStatus(`We could not load this form. ${error.message || 'Please try again later.'}`, true);
  }
}

loadStudentForm();
