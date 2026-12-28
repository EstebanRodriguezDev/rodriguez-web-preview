export function initFooterNavigation() {
	const button = document.querySelector( 'button[data-rw-footer-disclosure]' );
	if ( ! button ) return;

	const item = button.parentElement;
	let openedBy = null;
	const setOpen = ( source ) => {
		openedBy = source;
		button.setAttribute( 'aria-expanded', String( source !== null ) );
	};

	item.addEventListener( 'pointerenter', ( event ) => {
		if ( event.pointerType === 'mouse' && openedBy === null ) setOpen( 'hover' );
	} );
	item.addEventListener( 'pointerleave', ( event ) => {
		if ( event.pointerType !== 'mouse' || openedBy !== 'hover' ) return;
		const focused = document.activeElement;
		if ( focused === button || ! item.contains( focused ) ) setOpen( null );
	} );
	button.addEventListener( 'click', () => {
		button.focus();
		setOpen( openedBy === 'activation' ? null : 'activation' );
	} );
	item.addEventListener( 'focusout', ( event ) => {
		if ( ! item.contains( event.relatedTarget ) ) setOpen( null );
	} );
	document.addEventListener( 'keydown', ( event ) => {
		if ( event.key !== 'Escape' || openedBy === null ) return;
		const restoreFocus = item.contains( document.activeElement );
		if ( restoreFocus ) button.focus();
		setOpen( null );
	}, true );
}
