export default function PlayerName({ name, position }: { name: string; position: string }) {
    // Defenses already carry "D/ST" in their name.
    return <span>{name}{!name.endsWith(position) && <> <span className="muted">{position}</span></>}</span>
}
