import * as THREE from 'three';
// Kemik yardımcıları (dünya uzayında yönlendirme).
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), pq = new THREE.Quaternion(), I = new THREE.Quaternion();
export const wpos = (o, v = new THREE.Vector3()) => v.setFromMatrixPosition(o.matrixWorld);
export function setWorldQuat(bone, wq) { bone.parent.matrixWorld.decompose(a, pq, c); bone.quaternion.copy(pq.invert().multiply(wq)); bone.updateMatrixWorld(true); }
export function aimBone(bone, child, dir, w = 1) { wpos(bone, a); wpos(child, b).sub(a).normalize(); q.setFromUnitVectors(b, dir); if (w < 1) q.slerpQuaternions(I, q.clone(), w); bone.matrixWorld.decompose(a, q2, c); setWorldQuat(bone, q.multiply(q2).clone()); }
export function rotateWorld(bone, rv) { const l = rv.length(); if (l < 1e-4) return; q.setFromAxisAngle(b.copy(rv).multiplyScalar(1 / l), l); bone.matrixWorld.decompose(a, q2, c); setWorldQuat(bone, q.multiply(q2).clone()); }
export const bones = root => { const m = {}; root.traverse(o => { if (o.isBone) m[o.name.replace('Bip01_', '')] = o; }); m.root = m.Bip01; return m; };
