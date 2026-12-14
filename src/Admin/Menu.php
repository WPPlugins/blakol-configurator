<?php
/**
 * The "Configurator" submenu under WooCommerce.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Admin;
defined( 'ABSPATH' ) || exit;
final class Menu {
	public const CAPABILITY = 'manage_woocommerce';
	private BuilderPage $builder_page;
	public function __construct( BuilderPage $builder_page ) {
		$this->builder_page = $builder_page;
	}
	public function register(): void {
		add_action( 'admin_menu', [ $this, 'add_menu_page' ] );
	}
	public function add_menu_page(): void {
		add_submenu_page(
			'woocommerce',
			__( 'Configurator', 'blakol-configurator' ),
			__( 'Configurator', 'blakol-configurator' ),
			self::CAPABILITY,
			BuilderPage::PAGE_SLUG,
			[ $this->builder_page, 'render' ]
		);
	}
}
