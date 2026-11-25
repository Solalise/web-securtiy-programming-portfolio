import { selectCoreAboutSkills, type AboutSkill } from "@/lib/about-presentation";

export default function AboutSkills({ skills }: { skills: AboutSkill[] }) {
  return <div className="about-core-skills">{selectCoreAboutSkills(skills).map(group => <section className="about-core-group" key={group.category}><h3>{group.category}</h3>{group.names.length ? <ul>{group.names.map(name => <li key={name}>{name}</li>)}</ul> : <p className="about-muted">등록된 사용 기록이 없습니다.</p>}</section>)}</div>;
}
