const learners = [
  { name: "Mika", level: "Year 4" },
  { name: "Rafi", level: "Year 2" },
  { name: "Nori", level: "Pre-school" },
];

export default function Home() {
  return (
    <main>
      <p className="tag">Development preview</p>
      <h1>Teku Tutor</h1>
      <p>Sample learner profiles for the 2027 school year.</p>
      <section aria-labelledby="learners">
        <h2 id="learners">Learners</h2>
        <ul>{learners.map(({ name, level }) => (
          <li key={name}><strong>{name}</strong><span>{level}</span></li>
        ))}</ul>
      </section>
    </main>
  );
}
