import assert from 'node:assert/strict';
import test from 'node:test';

import { Bone, Group, Matrix4, Vector3 } from 'three';

import { Contacts } from '../src/heist/cast/contacts';

function rider() {
  const group = new Group();
  for (const side of ['L', 'R']) {
    const boot = new Bone(), toe = new Bone();
    boot.name = 'Boot' + side;
    boot.position.set(side === 'L' ? -0.116 : 0.116, 0.086, 0);
    toe.name = 'Toe' + side;
    toe.position.set(0, -0.05, -0.103);
    boot.add(toe);
    group.add(boot);
  }
  return group;
}

function sample(contacts: Contacts, index: number) {
  const transform = new Matrix4();
  contacts.mesh.getMatrixAt(index, transform);
  const position = new Vector3().setFromMatrixPosition(transform);
  const scale = new Vector3().setFromMatrixScale(transform);
  const density = contacts.mesh.geometry.getAttribute('density').getX(index);
  return { position, scale, density };
}

test('Boot shadows use the current pose and soften under a lifted heel', () => {
  const contacts = new Contacts(new Group());
  const actor = rider();
  actor.position.set(-0.5, 12, -117);
  actor.rotation.y = Math.PI / 2;
  actor.scale.setScalar(1.04);
  contacts.actor(actor, 2);
  actor.getObjectByName('BootR')!.position.y += 0.12;
  contacts.settle();
  assert.equal(contacts.mesh.count, 5);
  const left = sample(contacts, 1), right = sample(contacts, 3);
  assert.ok(left.position.distanceTo(new Vector3(-0.5, 12.022, -117 + 0.116 * 1.04)) < 1e-5);
  assert.ok(sample(contacts, 2).position.x < left.position.x - 0.14);
  assert.ok(right.density < left.density / 3);
  assert.ok(right.scale.x > left.scale.x);
  contacts.clear();
  contacts.actor(actor, 12);
  contacts.settle();
  assert.equal(contacts.mesh.count, 1);
  contacts.dispose();
});

test('Contact stays above courtyard stone and inside raised floor edges', () => {
  const contacts = new Contacts(new Group());
  const actor = rider();
  actor.position.set(0, 0, 30);
  contacts.actor(actor, 2);
  contacts.settle();
  assert.ok(sample(contacts, 1).position.y > 0.014);
  contacts.clear();
  actor.position.set(0, 0.048, 84.98);
  contacts.actor(actor, 0);
  contacts.settle();
  for (let i = 0; i < contacts.mesh.count; i++) {
    const { position, scale } = sample(contacts, i);
    assert.ok(position.y > 0.048);
    assert.ok(position.z + scale.z / 2 <= 85.00001);
  }
  contacts.dispose();
});
