( function () {
	'use strict';

	var root = document.getElementById( 'rw-contact-settings-page' );

	if ( ! root ) {
		return;
	}

	root.classList.add( 'rw-contact-js' );

	var tabs = Array.prototype.slice.call( root.querySelectorAll( '[role="tab"]' ) );
	var panels = Array.prototype.slice.call( root.querySelectorAll( '[data-rw-tab-panel]' ) );
	var extras = Array.prototype.slice.call( root.querySelectorAll( '[data-rw-tab-extra]' ) );

	if ( ! tabs.length ) {
		return;
	}

	var layout = root.querySelector( '.rw-contact-layout' );
	var searchInput = document.getElementById( 'rw-contact-search' );
	var onlyChangedInput = document.getElementById( 'rw-contact-only-changed' );
	var changedTotal = document.getElementById( 'rw-contact-changed-total' );
	var resultsEl = document.getElementById( 'rw-contact-search-results' );
	var resultsCount = document.getElementById( 'rw-contact-search-count' );
	var resultsBody = document.getElementById( 'rw-contact-results-body' );
	var saveState = document.getElementById( 'rw-contact-save-state' );
	var discardLink = document.getElementById( 'rw-contact-discard' );
	var indexList = document.getElementById( 'rw-contact-index-list' );
	var indexEmpty = document.getElementById( 'rw-contact-index-empty' );
	var indexSelect = document.getElementById( 'rw-contact-section-select' );
	var form = document.getElementById( 'rw-contact-settings-form' );
	var state = {
		tab: root.getAttribute( 'data-rw-active-tab' ) || tabs[ 0 ].getAttribute( 'data-rw-tab' ),
		query: '',
		onlyChanged: false,
		submitting: false
	};
	var fields = [];
	var fieldByKey = {};

	function normalize( value ) {
		var text = String( value === null || value === undefined ? '' : value ).toLowerCase();

		if ( text.normalize ) {
			text = text.normalize( 'NFD' ).replace( /[\u0300-\u036f]/g, '' );
		}

		return text;
	}

	function findControl( wrapper ) {
		var controls = wrapper.querySelectorAll( 'input, textarea, select' );

		for ( var i = 0; i < controls.length; i++ ) {
			var control = controls[ i ];
			var type = ( control.getAttribute( 'type' ) || '' ).toLowerCase();

			if ( 'INPUT' === control.tagName && ( 'hidden' === type || 'checkbox' === type || 'radio' === type || 'submit' === type || 'button' === type ) ) {
				continue;
			}

			return control;
		}

		return null;
	}

	Array.prototype.forEach.call( root.querySelectorAll( '[data-rw-field]' ), function ( wrapper ) {
		var control = findControl( wrapper );

		if ( ! control ) {
			return;
		}

		var saved = control.value;
		var original = wrapper.getAttribute( 'data-rw-default' );
		var section = wrapper.closest ? wrapper.closest( '[data-rw-section]' ) : null;
		var panel = wrapper.closest ? wrapper.closest( '[data-rw-tab-panel]' ) : null;
		var tab = wrapper.getAttribute( 'data-rw-tab' ) || ( panel ? panel.getAttribute( 'data-rw-tab-panel' ) : '' );
		var block = wrapper.getAttribute( 'data-rw-block' ) || '';
		var title = section ? section.querySelector( '.rw-contact-section-title' ) : null;

		if ( ! block && title ) {
			block = title.textContent.trim();
		}

		var field = {
			key: wrapper.getAttribute( 'data-rw-field' ),
			wrapper: wrapper,
			control: control,
			saved: saved,
			original: original === null ? saved : original,
			label: wrapper.getAttribute( 'data-rw-label' ) || '',
			help: wrapper.getAttribute( 'data-rw-help' ) || '',
			block: block,
			tab: tab,
			section: section,
			badge: wrapper.querySelector( '[data-rw-field-changed]' ),
			revert: wrapper.querySelector( '[data-rw-revert]' ),
			originalLine: wrapper.querySelector( '[data-rw-original]' ),
			error: wrapper.querySelector( '[data-rw-field-error]' ),
			empty: wrapper.getAttribute( 'data-rw-empty-keeps-prev' ) === '1',
			invalid: false
		};

		fields.push( field );
		fieldByKey[ field.key ] = field;
	} );

	function isChanged( field ) {
		return field.control.value !== field.original;
	}

	function isDirty( field ) {
		return field.control.value !== field.saved;
	}

	function sectionChanged( section ) {
		for ( var i = 0; i < fields.length; i++ ) {
			if ( fields[ i ].section === section && isChanged( fields[ i ] ) ) {
				return true;
			}
		}

		return false;
	}

	function changedCount() {
		var count = 0;

		for ( var i = 0; i < fields.length; i++ ) {
			if ( isChanged( fields[ i ] ) ) {
				count++;
			}
		}

		return count;
	}

	function dirtyCount() {
		var count = 0;

		for ( var i = 0; i < fields.length; i++ ) {
			if ( isDirty( fields[ i ] ) ) {
				count++;
			}
		}

		return count;
	}

	function tabChangedCount( tab ) {
		var count = 0;

		for ( var i = 0; i < fields.length; i++ ) {
			if ( fields[ i ].tab === tab && isChanged( fields[ i ] ) ) {
				count++;
			}
		}

		return count;
	}

	function syncField( field ) {
		var changed = isChanged( field );
		var dirty = isDirty( field );

		field.wrapper.classList.toggle( 'is-changed', changed );
		field.wrapper.classList.toggle( 'is-dirty', dirty );
		field.wrapper.classList.toggle( 'is-invalid', !! field.invalid );

		if ( field.badge ) {
			field.badge.hidden = ! changed;
		}

		if ( field.originalLine ) {
			field.originalLine.hidden = ! changed;
			field.originalLine.textContent = 'Original: ' + field.original;
		}

		if ( field.revert ) {
			if ( changed ) {
				field.revert.hidden = false;
				field.revert.textContent = 'Volver al original';
			} else if ( dirty ) {
				field.revert.hidden = false;
				field.revert.textContent = 'Volver al valor guardado';
			} else {
				field.revert.hidden = true;
				field.revert.textContent = 'Volver al original';
			}
		}

		if ( field.error ) {
			field.error.hidden = ! field.invalid;
		}

		if ( field.control ) {
			if ( field.invalid ) {
				field.control.setAttribute( 'aria-invalid', 'true' );
			} else {
				field.control.removeAttribute( 'aria-invalid' );
			}
		}
	}

	function updateSaveBar() {
		if ( ! saveState ) {
			return;
		}

		var count = dirtyCount();

		if ( 0 === count ) {
			saveState.textContent = 'Todo guardado';
			saveState.classList.remove( 'is-dirty' );
		} else {
			saveState.textContent = count + ' ' + ( 1 === count ? 'cambio sin guardar' : 'cambios sin guardar' );
			saveState.classList.add( 'is-dirty' );
		}
	}

	function updateChangedTotal() {
		if ( changedTotal ) {
			changedTotal.textContent = String( changedCount() );
		}
	}

	function syncSectionMarks() {
		Array.prototype.forEach.call( root.querySelectorAll( 'details[data-rw-section]' ), function ( section ) {
			var changed = sectionChanged( section );
			var badge = section.querySelector( '[data-rw-section-changed]' );

			section.classList.toggle( 'is-changed', changed );

			if ( badge ) {
				badge.hidden = ! changed;
			}
		} );
	}

	function syncEmptyMessages() {
		Array.prototype.forEach.call( root.querySelectorAll( '[data-rw-empty-for]' ), function ( message ) {
			var tab = message.getAttribute( 'data-rw-empty-for' );
			var show = state.onlyChanged && 0 === tabChangedCount( tab );

			message.classList.toggle( 'is-visible', show );
			message.hidden = ! show;
		} );
	}

	function currentTabPanel() {
		for ( var i = 0; i < panels.length; i++ ) {
			if ( panels[ i ].getAttribute( 'data-rw-tab-panel' ) === state.tab ) {
				return panels[ i ];
			}
		}

		return null;
	}

	function currentTabSections() {
		var panel = currentTabPanel();

		return panel ? Array.prototype.slice.call( panel.querySelectorAll( 'details[data-rw-section]' ) ) : [];
	}

	function renderIndex() {
		var sections = currentTabSections();

		if ( indexList ) {
			indexList.innerHTML = '';

			sections.forEach( function ( section ) {
				var changed = sectionChanged( section );

				if ( state.onlyChanged && ! changed ) {
					return;
				}

				var title = section.querySelector( '.rw-contact-section-title' );
				var slug = section.getAttribute( 'data-rw-section' );
				var item = document.createElement( 'li' );
				var link = document.createElement( 'a' );
				var name = document.createElement( 'span' );
				var badge = document.createElement( 'span' );

				item.className = 'rw-contact-index-item' + ( changed ? ' is-changed' : '' );
				link.className = 'rw-contact-index-link' + ( changed ? ' is-changed' : '' );
				link.href = '#' + section.id;
				link.setAttribute( 'data-rw-goto-section', slug );
				name.className = 'rw-contact-index-name';
				name.textContent = title ? title.textContent.trim() : slug;
				badge.className = 'rw-contact-badge-changed rw-contact-index-changed';
				badge.setAttribute( 'data-rw-index-changed', '' );
				badge.textContent = 'Cambiado';
				badge.hidden = ! changed;
				link.appendChild( name );
				link.appendChild( badge );
				item.appendChild( link );
				indexList.appendChild( item );
			} );
		}

		if ( indexEmpty ) {
			var showEmpty = state.onlyChanged && ( ! indexList || 0 === indexList.children.length );
			indexEmpty.classList.toggle( 'is-visible', showEmpty );
			indexEmpty.hidden = ! showEmpty;
		}

		if ( indexSelect ) {
			indexSelect.innerHTML = '';
			var placeholder = document.createElement( 'option' );
			placeholder.value = '';
			placeholder.textContent = 'Elegí una sección…';
			indexSelect.appendChild( placeholder );
			var selectable = 0;

			sections.forEach( function ( section ) {
				var changed = sectionChanged( section );

				if ( state.onlyChanged && ! changed ) {
					return;
				}

				var title = section.querySelector( '.rw-contact-section-title' );
				var option = document.createElement( 'option' );
				option.value = section.getAttribute( 'data-rw-section' );
				option.textContent = ( title ? title.textContent.trim() : option.value ) + ( changed ? ' · Cambiado' : '' );
				indexSelect.appendChild( option );
				selectable++;
			} );

			if ( state.onlyChanged && 0 === selectable ) {
				var noneOption = document.createElement( 'option' );
				noneOption.value = '';
				noneOption.disabled = true;
				noneOption.textContent = 'No hay secciones cambiadas en esta pestaña.';
				indexSelect.appendChild( noneOption );
			}

			indexSelect.value = '';
		}
	}

	function applyFilterVisibility() {
		Array.prototype.forEach.call( root.querySelectorAll( '[data-rw-section]' ), function ( section ) {
			var hideSection = state.onlyChanged && ! sectionChanged( section );
			section.hidden = hideSection;
		} );

		fields.forEach( function ( field ) {
			field.wrapper.hidden = state.onlyChanged && ! isChanged( field );
		} );

		Array.prototype.forEach.call( root.querySelectorAll( 'details[data-rw-advanced]' ), function ( details ) {
			if ( ! state.onlyChanged ) {
				details.hidden = false;
				return;
			}

			var anyVisible = Array.prototype.slice.call( details.querySelectorAll( '[data-rw-field]' ) ).some( function ( wrapper ) {
				return ! wrapper.hidden;
			} );

			details.hidden = ! anyVisible;
		} );
	}

	function renderResults() {
		var raw = state.query.trim();

		if ( ! resultsEl || ! resultsBody || ! raw ) {
			return;
		}

		var tokens = normalize( raw ).split( /\s+/ ).filter( Boolean );
		var hits = [];

		fields.forEach( function ( field ) {
			if ( state.onlyChanged && ! isChanged( field ) ) {
				return;
			}

			var haystack = normalize( [ field.label, field.block, field.help, field.control.value, field.original ].join( ' ' ) );
			var matches = tokens.every( function ( token ) {
				return -1 !== haystack.indexOf( token );
			} );

			if ( matches ) {
				hits.push( field );
			}
		} );

		if ( resultsCount ) {
			resultsCount.textContent = hits.length + ' ' + ( 1 === hits.length ? 'texto encontrado' : 'textos encontrados' );
		}

		resultsBody.innerHTML = '';

		if ( ! hits.length ) {
			var empty = document.createElement( 'div' );
			var emptyText = document.createElement( 'p' );

			empty.className = 'rw-contact-results-empty';
			emptyText.textContent = 'No encontramos textos con «' + raw + '». Probá con otra palabra.';
			empty.appendChild( emptyText );
			resultsBody.appendChild( empty );
		} else {
			var list = document.createElement( 'ul' );

			list.className = 'rw-contact-results-list';

			hits.forEach( function ( field ) {
				var item = document.createElement( 'li' );
				var button = document.createElement( 'button' );
				var top = document.createElement( 'span' );
				var strong = document.createElement( 'strong' );
				var value = document.createElement( 'span' );

				button.type = 'button';
				button.className = 'rw-contact-result';
				button.setAttribute( 'data-rw-goto-field', field.key );
				top.className = 'rw-contact-result-top';
				top.appendChild( document.createTextNode( field.block + ' · ' ) );
				strong.textContent = field.label;
				top.appendChild( strong );
				value.className = 'rw-contact-result-text';
				value.textContent = field.control.value;
				button.appendChild( top );
				button.appendChild( value );
				item.appendChild( button );
				list.appendChild( item );
			} );

			resultsBody.appendChild( list );
		}

		resultsEl.classList.add( 'is-open' );
		resultsEl.hidden = false;
	}

	function renderSearch() {
		var raw = state.query.trim();

		if ( ! resultsEl || ! layout ) {
			return;
		}

		if ( raw ) {
			layout.hidden = true;
			renderResults();
		} else {
			layout.hidden = false;
			resultsEl.classList.remove( 'is-open' );
			resultsEl.hidden = true;

			if ( resultsBody ) {
				resultsBody.innerHTML = '';
			}

			if ( resultsCount ) {
				resultsCount.textContent = '';
			}
		}
	}

	function refreshField( field ) {
		syncField( field );
		updateSaveBar();
		updateChangedTotal();
		syncSectionMarks();
		applyFilterVisibility();
		renderIndex();
		syncEmptyMessages();

		if ( state.query.trim() ) {
			renderResults();
		}
	}

	function refreshAll() {
		fields.forEach( syncField );
		updateSaveBar();
		updateChangedTotal();
		syncSectionMarks();
		renderIndex();
		applyFilterVisibility();
		syncEmptyMessages();

		if ( state.query.trim() ) {
			renderResults();
		}
	}

	function prepareDetails() {
		panels.forEach( function ( panel ) {
			var sections = Array.prototype.slice.call( panel.querySelectorAll( 'details[data-rw-section]' ) );

			sections.forEach( function ( section, index ) {
				if ( index === 0 ) {
					section.setAttribute( 'open', '' );
				} else {
					section.removeAttribute( 'open' );
				}
			} );
		} );

		root.querySelectorAll( 'details[data-rw-advanced]' ).forEach( function ( details ) {
			details.removeAttribute( 'open' );
		} );
	}

	function activate( name, focusTab ) {
		var selected = tabs.filter( function ( tab ) {
			return tab.getAttribute( 'data-rw-tab' ) === name;
		} );

		if ( ! selected.length ) {
			name = tabs[ 0 ].getAttribute( 'data-rw-tab' );
		}

		state.tab = name;

		tabs.forEach( function ( tab ) {
			var active = tab.getAttribute( 'data-rw-tab' ) === name;

			tab.classList.toggle( 'nav-tab-active', active );
			tab.setAttribute( 'aria-selected', active ? 'true' : 'false' );
			tab.setAttribute( 'tabindex', active ? '0' : '-1' );

			if ( active && focusTab ) {
				tab.focus();
			}
		} );

		panels.forEach( function ( panel ) {
			panel.hidden = panel.getAttribute( 'data-rw-tab-panel' ) !== name;
		} );

		extras.forEach( function ( extra ) {
			extra.hidden = extra.getAttribute( 'data-rw-tab-extra' ) !== name;
		} );

		root.setAttribute( 'data-rw-active-tab', name );

		if ( window.history && window.history.replaceState && window.URL ) {
			var url = new window.URL( window.location.href );

			url.searchParams.set( 'tab', name );
			window.history.replaceState( null, '', url.toString() );
		}

		renderIndex();
		applyFilterVisibility();
		syncEmptyMessages();
	}

	function openFieldAncestors( field ) {
		var node = field.wrapper;

		while ( node && node !== root ) {
			if ( 'DETAILS' === node.tagName ) {
				node.open = true;
			}

			node = node.parentNode;
		}
	}

	function scrollBehavior() {
		var reduced = window.matchMedia && window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;

		return reduced ? 'auto' : 'smooth';
	}

	function revealField( field ) {
		if ( ! field ) {
			return;
		}

		if ( state.query.trim() ) {
			state.query = '';
			if ( searchInput ) {
				searchInput.value = '';
			}
			renderSearch();
		}

		if ( state.onlyChanged && ! isChanged( field ) ) {
			state.onlyChanged = false;
			if ( onlyChangedInput ) {
				onlyChangedInput.checked = false;
			}
		}

		if ( state.tab !== field.tab ) {
			activate( field.tab, false );
		}

		openFieldAncestors( field );
		field.wrapper.hidden = false;
		refreshAll();

		try {
			field.wrapper.scrollIntoView( { behavior: scrollBehavior(), block: 'center' } );
		} catch ( error ) {
			field.wrapper.scrollIntoView();
		}

		try {
			field.control.focus( { preventScroll: true } );
		} catch ( error ) {
			field.control.focus();
		}
	}

	function findSection( slug ) {
		var sections = root.querySelectorAll( '[data-rw-section]' );

		for ( var i = 0; i < sections.length; i++ ) {
			if ( sections[ i ].getAttribute( 'data-rw-section' ) === slug ) {
				return sections[ i ];
			}
		}

		return null;
	}

	function gotoSection( slug ) {
		var section = findSection( slug );

		if ( ! section ) {
			return;
		}

		var panel = section.closest ? section.closest( '[data-rw-tab-panel]' ) : null;
		var tab = panel ? panel.getAttribute( 'data-rw-tab-panel' ) : '';

		if ( tab && state.tab !== tab ) {
			activate( tab, false );
		}

		if ( 'DETAILS' === section.tagName ) {
			section.open = true;
		}

		section.hidden = false;

		try {
			section.scrollIntoView( { behavior: scrollBehavior(), block: 'start' } );
		} catch ( error ) {
			section.scrollIntoView();
		}

		var summary = section.querySelector( 'summary' );

		if ( summary ) {
			try {
				summary.focus( { preventScroll: true } );
			} catch ( error ) {
				summary.focus();
			}
		}
	}

	function clearSearch() {
		state.query = '';
		if ( searchInput ) {
			searchInput.value = '';
		}
		renderSearch();
	}

	function handleInitialField() {
		var key = '';

		try {
			key = new window.URL( window.location.href ).searchParams.get( 'rw-field' ) || '';
		} catch ( error ) {
			var match = /[?&]rw-field=([^&]+)/.exec( window.location.search );

			if ( match ) {
				key = decodeURIComponent( match[ 1 ] );
			}
		}

		if ( key && fieldByKey[ key ] ) {
			revealField( fieldByKey[ key ] );
		}
	}

	prepareDetails();

	fields.forEach( function ( field ) {
		var eventName = 'SELECT' === field.control.tagName ? 'change' : 'input';

		field.control.addEventListener( eventName, function () {
			if ( '' !== field.control.value.trim() ) {
				field.invalid = false;
			}

			refreshField( field );
		} );

		field.control.addEventListener( 'blur', function () {
			if ( field.empty ) {
				field.invalid = '' === field.control.value.trim();
			} else {
				field.invalid = false;
			}

			syncField( field );
		} );

		syncField( field );
	} );

	tabs.forEach( function ( tab, index ) {
		tab.addEventListener( 'click', function () {
			if ( state.query.trim() ) {
				clearSearch();
			}

			activate( tab.getAttribute( 'data-rw-tab' ), false );
		} );

		tab.addEventListener( 'keydown', function ( event ) {
			var next = null;

			if ( 'ArrowRight' === event.key ) {
				next = ( index + 1 ) % tabs.length;
			} else if ( 'ArrowLeft' === event.key ) {
				next = ( index - 1 + tabs.length ) % tabs.length;
			} else if ( 'Home' === event.key ) {
				next = 0;
			} else if ( 'End' === event.key ) {
				next = tabs.length - 1;
			}

			if ( null === next ) {
				return;
			}

			event.preventDefault();
			activate( tabs[ next ].getAttribute( 'data-rw-tab' ), true );
		} );
	} );

	if ( searchInput ) {
		searchInput.addEventListener( 'input', function () {
			state.query = searchInput.value;
			renderSearch();
		} );
	}

	if ( onlyChangedInput ) {
		onlyChangedInput.addEventListener( 'change', function () {
			state.onlyChanged = onlyChangedInput.checked;

			if ( state.onlyChanged ) {
				currentTabSections().forEach( function ( section ) {
					if ( sectionChanged( section ) ) {
						section.open = true;
					}
				} );
			}

			refreshAll();
			renderSearch();
		} );
	}

	if ( indexSelect ) {
		indexSelect.addEventListener( 'change', function () {
			var value = indexSelect.value;

			if ( ! value ) {
				return;
			}

			gotoSection( value );
			indexSelect.value = '';
		} );
	}

	if ( discardLink ) {
		discardLink.addEventListener( 'click', function ( event ) {
			event.preventDefault();
			window.location.reload();
		} );
	}

	if ( form ) {
		form.addEventListener( 'submit', function () {
			state.submitting = true;
		} );
	}

	window.addEventListener( 'beforeunload', function ( event ) {
		if ( state.submitting || 0 === dirtyCount() ) {
			return;
		}

		event.preventDefault();
		event.returnValue = '';

		return '';
	} );

	document.addEventListener( 'click', function ( event ) {
		var target = event.target;

		if ( ! target || ! target.closest ) {
			return;
		}

		var noticeLink = target.closest( '.rw-contact-notice-link' );

		if ( noticeLink ) {
			var href = noticeLink.getAttribute( 'href' ) || '';
			var fieldKey = '';

			try {
				fieldKey = new window.URL( noticeLink.href ).searchParams.get( 'rw-field' ) || '';
			} catch ( error ) {
				var fieldMatch = /[?&]rw-field=([^&]+)/.exec( href );

				if ( fieldMatch ) {
					fieldKey = decodeURIComponent( fieldMatch[ 1 ] );
				}
			}

			if ( fieldKey && fieldByKey[ fieldKey ] ) {
				event.preventDefault();
				revealField( fieldByKey[ fieldKey ] );
				return;
			}
		}

		var result = target.closest( '[data-rw-goto-field]' );

		if ( result ) {
			event.preventDefault();
			revealField( fieldByKey[ result.getAttribute( 'data-rw-goto-field' ) ] );
			return;
		}

		var indexLink = target.closest( '[data-rw-goto-section]' );

		if ( indexLink ) {
			event.preventDefault();
			gotoSection( indexLink.getAttribute( 'data-rw-goto-section' ) );
			return;
		}

		var revert = target.closest( '[data-rw-revert]' );

		if ( revert ) {
			var wrapper = revert.closest( '[data-rw-field]' );
			var field = wrapper ? fieldByKey[ wrapper.getAttribute( 'data-rw-field' ) ] : null;

			if ( field ) {
				if ( isChanged( field ) ) {
					field.control.value = field.original;
				} else if ( isDirty( field ) ) {
					field.control.value = field.saved;
				}

				field.invalid = false;
				refreshField( field );

				if ( field.revert && field.revert.hidden && field.control ) {
					field.control.focus();
				}
			}

			return;
		}

		var openAll = target.closest( '[data-rw-open-all]' );

		if ( openAll ) {
			currentTabSections().forEach( function ( section ) {
				section.open = true;
			} );
			return;
		}

		var closeAll = target.closest( '[data-rw-close-all]' );

		if ( closeAll ) {
			currentTabSections().forEach( function ( section ) {
				section.open = false;
			} );
		}
	} );

	activate( root.getAttribute( 'data-rw-active-tab' ) || tabs[ 0 ].getAttribute( 'data-rw-tab' ), false );
	refreshAll();
	handleInitialField();
}() );
