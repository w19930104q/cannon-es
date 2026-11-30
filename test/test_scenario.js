var Cannon = require('../src/Cannon');

var Vec3 = Cannon.Vec3;

function boxAt(x, y, z, hx, hy, hz) {
    var body = new Cannon.Body({ mass: 1 });
    body.addShape(new Cannon.Box(new Vec3(hx, hy, hz)));
    body.position.set(x, y, z);
    return body;
}

function groundAt(y) {
    var body = new Cannon.Body({ mass: 0 });
    body.addShape(new Cannon.Plane());
    body.position.set(0, y, 0);
    body.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    return body;
}

function penetrationOf(contact) {
    var tmp = new Vec3();
    contact.bj.position.vadd(contact.rj, tmp);
    tmp.vsub(contact.bi.position, tmp);
    tmp.vsub(contact.ri, tmp);
    return contact.ni.dot(tmp);
}

function stepN(world, n, dt) {
    for (var i = 0; i < n; i++) world.step(dt);
}

function maxPenetration(world) {
    var max = 0;
    for (var i = 0; i < world.contacts.length; i++) {
        var p = penetrationOf(world.contacts[i]);
        if (p < max) max = p;
    }
    return -max;
}

function allPenetrations(world) {
    var pens = [];
    for (var i = 0; i < world.contacts.length; i++) {
        pens.push(penetrationOf(world.contacts[i]));
    }
    return pens;
}

// ===========================
// Scenario: solver-flow=stack4;warm-start;iterate10;sleep;wake;iterate10
// ===========================
console.log('========================================================');
console.log(' Scenario: stack4; warm-start; iterate10; sleep; wake; iterate10');
console.log('========================================================\n');

var dt = 1 / 60;
var world = new Cannon.World();
world.gravity.set(0, -9.82, 0);
world.solver.iterations = 10;
world.solver.tolerance = 1e-7;
world.broadphase = new Cannon.NaiveBroadphase();

var half = 0.5;
world.addBody(groundAt(0));
world.addBody(boxAt(0, half,     0, half, half, half));
world.addBody(boxAt(0, half * 3, 0, half, half, half));
world.addBody(boxAt(0, half * 5, 0, half, half, half));
world.addBody(boxAt(0, half * 7, 0, half, half, half));

// Phase 1: warm-start (let stack settle)
console.log('[warm-start] settling for 120 steps...');
stepN(world, 120, dt);
console.log('  max penetration:', maxPenetration(world).toFixed(6));

// Phase 2: iterate10
console.log('[iterate10] running 10 iterations...');
stepN(world, 10, dt);
var penStable = maxPenetration(world);
console.log('  stable max penetration:', penStable.toFixed(6));
var stablePens = allPenetrations(world);
console.log('  stable penetrations:', JSON.stringify(stablePens.map(function(p) { return +p.toFixed(6); })));

// Phase 3: sleep (pause — do nothing)
console.log('[sleep] pausing simulation...');
var sleepPositions = world.bodies.map(function(b) { return { id: b.id, y: b.position.y }; });

// Phase 4: wake (single step)
console.log('[wake] resuming with 1 step...');
world.step(dt);
var penResume = maxPenetration(world);
console.log('  resume max penetration:', penResume.toFixed(6));
var resumePens = allPenetrations(world);
console.log('  resume penetrations:', JSON.stringify(resumePens.map(function(p) { return +p.toFixed(6); })));

// Phase 5: iterate10
console.log('[iterate10] running 10 more iterations...');
stepN(world, 10, dt);
var penFinal = maxPenetration(world);
console.log('  final max penetration:', penFinal.toFixed(6));

// Side-by-side comparison
console.log('\n--- Side-by-side penetration comparison ---');
console.log('           stable  |  resume 1st frame');
for (var i = 0; i < Math.max(stablePens.length, resumePens.length); i++) {
    var s = stablePens[i] !== undefined ? stablePens[i].toFixed(6) : '   N/A  ';
    var r = resumePens[i] !== undefined ? resumePens[i].toFixed(6) : '   N/A  ';
    console.log('  contact ' + i + ':  ' + s + '  |  ' + r);
}

var delta = penResume - penStable;
console.log('\nDelta (resume - stable):', delta.toFixed(6));
if (Math.abs(delta) < 0.02) {
    console.log('RESULT: PASS — resume penetration comparable to stable. No sinking.');
} else {
    console.log('RESULT: FAIL — resume penetration differs significantly from stable.');
}

// ===========================
// Control: single new box falling
// ===========================
console.log('\n========================================================');
console.log(' Control: new falling box (cold start verification)');
console.log('========================================================\n');

var ctrl = new Cannon.World();
ctrl.gravity.set(0, -9.82, 0);
ctrl.solver.iterations = 10;
ctrl.broadphase = new Cannon.NaiveBroadphase();
ctrl.addBody(groundAt(0));
var ctrlBox = boxAt(0, 2, 0, 0.5, 0.5, 0.5);
ctrl.addBody(ctrlBox);

// Step until first contact then immediately check
var gotContact = false;
for (var s = 0; s < 100; s++) {
    ctrl.step(dt);
    if (ctrl.contacts.length > 0 && !gotContact) {
        gotContact = true;
        var firstMult = ctrl.contacts[0].multiplier;
        console.log('First contact at step', s + 1);
        console.log('  contact multiplier after solve:', firstMult.toFixed(4));
        // The multiplier is non-zero because solver computed it,
        // but it started from 0 internally. Let's verify the next step
        // uses warm-start correctly.
        var prevMult = firstMult;
        ctrl.step(dt);
        var nextMult = ctrl.contacts.length > 0 ? ctrl.contacts[0].multiplier : -1;
        console.log('Next step multiplier:', nextMult.toFixed(4));
        console.log('  ratio:', nextMult > 0 ? (nextMult / prevMult).toFixed(4) : 'N/A');
        break;
    }
}

// Verify: a brand new ContactEquation has multiplier === 0
var freshEq = new Cannon.ContactEquation(
    new Cannon.Body({ mass: 1 }),
    new Cannon.Body({ mass: 0 })
);
console.log('\nFresh equation multiplier:', freshEq.multiplier,
    freshEq.multiplier === 0 ? '(cold start: zero impulse)' : '(UNEXPECTED)');

console.log('\nDone.');
